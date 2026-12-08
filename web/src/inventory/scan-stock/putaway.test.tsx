import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import { apiError } from "../../test/fake-api";
import type { FakeApiRoutes } from "../../test/fake-api";
import { inventoryMe, openInventory } from "../../test/inventory-api";
import "../../test/slow-app-flows";

type Status = "moved" | "already_there" | "rejected";
const reply = (code: string, status: Status, reason: string | null = null) =>
  Response.json({
    client_uuid: "00000000-0000-4000-8000-000000000001",
    results: [{ code, status, reason, params: {} }],
  });

async function open(routes: FakeApiRoutes, permissions = ["stock.putaway"]) {
  const opened = await openInventory({
    path: "/inventory/putaway",
    me: inventoryMe({ permissions }),
    routes,
  });
  const user = userEvent.setup();
  await user.type(await screen.findByRole("textbox", { name: "Ubicación" }), "LOC-1{Enter}");
  const unit = await screen.findByRole("textbox", { name: "Unidad o lote" });
  return { ...opened, user, unit };
}
const posts = (api: { requests: { method: string; body?: unknown }[] }) =>
  api.requests.filter((request) => request.method === "POST");

test("each scanned unit is its own request with its own client_uuid and shows its own result", async () => {
  const { api, user, unit } = await open({
    "POST /api/v1/inventory/putaway/": (request) => {
      const code = (request.body as { unit_codes: string[] }).unit_codes[0] ?? "";
      return code === "L-2" ? reply(code, "rejected", "putaway_no_stock") : reply(code, "moved");
    },
  });
  await user.type(unit, "L-1{Enter}L-2{Enter}");
  const table = await screen.findByRole("table", { name: "Resultado por unidad" });
  expect(await within(table).findByText("Acomodada")).toBeDefined();
  expect(await within(table).findByText("Rechazada")).toBeDefined();
  expect(within(table).getByText("No hay existencias de esta unidad para mover.")).toBeDefined();
  const bodies = posts(api).map(
    (request) =>
      request.body as { client_uuid: string; location_code: string; unit_codes: string[] },
  );
  expect(bodies.map((body) => body.unit_codes)).toEqual([["L-1"], ["L-2"]]);
  expect(bodies.every((body) => body.location_code === "LOC-1")).toBe(true);
  expect(new Set(bodies.map((body) => body.client_uuid)).size).toBe(2);
});

test("every result is announced in a live region", async () => {
  const { user, unit } = await open({
    "POST /api/v1/inventory/putaway/": () => reply("L-1", "already_there"),
  });
  await user.type(unit, "L-1{Enter}");
  await waitFor(() => {
    const live = [...document.querySelectorAll("[role=status]")].map((node) => node.textContent);
    expect(live.join(" ")).toContain("L-1: Ya estaba aquí");
  });
});

test("a 429 keeps the row, shows the wait and retries with the same client_uuid", async () => {
  let calls = 0;
  const { api, user, unit } = await open({
    "POST /api/v1/inventory/putaway/": () => {
      calls += 1;
      return calls === 1
        ? apiError(429, "throttled", { headers: { "Retry-After": "1" } })
        : reply("L-1", "moved");
    },
  });
  await user.type(unit, "L-1{Enter}");
  expect(await screen.findByText(/Reintenta en/)).toBeDefined();
  const retry = await screen.findByRole("button", { name: "Reintentar" });
  await waitFor(() => {
    expect((retry as HTMLButtonElement).disabled).toBe(false);
  });
  await user.click(retry);
  expect(await screen.findByText("Acomodada")).toBeDefined();
  const [first, second] = posts(api).map(
    (request) => (request.body as { client_uuid: string }).client_uuid,
  );
  expect(second).toBe(first);
});

test("an unknown location (404) is refused and asks to scan the location again", async () => {
  const { user, unit } = await open({
    "POST /api/v1/inventory/putaway/": () => apiError(404, "not_found"),
  });
  await user.type(unit, "L-1{Enter}");
  expect(await screen.findByText(/No encontramos esa ubicación/)).toBeDefined();
  expect(await screen.findByRole("textbox", { name: "Ubicación" })).toBeDefined();
});

test("without stock.putaway the route is not offered", async () => {
  await openInventory({ path: "/inventory/putaway", me: inventoryMe({ permissions: [] }) });
  await waitFor(() => {
    expect(screen.queryByRole("textbox", { name: "Ubicación" })).toBeNull();
  });
});
