import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import { apiError } from "../../test/fake-api";
import type { FakeApiRoutes } from "../../test/fake-api";
import { inventoryMe, openInventory } from "../../test/inventory-api";
import "../../test/slow-app-flows";

const UNIT = {
  lot_id: "70000000-0000-4000-8000-0000000000d1",
  lot_code: "L-9",
  piece_id: null,
  piece_code: null,
  quantity: "5.000000",
  unit: "pza",
};
const result = (closed: boolean, differences = 0) => ({
  id: "70000000-0000-4000-8000-0000000000e1",
  is_closed: closed,
  difference_count: differences,
  expected: [UNIT],
  found: [],
  missing: [UNIT],
  unexpected: [],
  unrecognized: ["XYZ"],
  ignored: [],
});
interface CountBody {
  client_uuid: string;
  location_code: string;
  scanned_codes: string[];
  preview: boolean;
}
const bodies = (api: { requests: { method: string; body?: unknown }[] }) =>
  api.requests
    .filter((request) => request.method === "POST")
    .map((request) => request.body as CountBody);

async function open(routes: FakeApiRoutes) {
  const opened = await openInventory({
    path: "/inventory/location-counts",
    me: inventoryMe({ permissions: ["stock.count"] }),
    routes,
  });
  const user = userEvent.setup();
  await user.type(await screen.findByRole("textbox", { name: "Ubicación" }), "LOC-1{Enter}");
  await user.type(
    await screen.findByRole("textbox", { name: "Unidad o lote" }),
    "L-1{Enter}XYZ{Enter}",
  );
  return { ...opened, user };
}
const counts = (state: "preview" | "close", differences = 1): FakeApiRoutes => ({
  "POST /api/v1/inventory/location-counts/": (request) =>
    Response.json(
      result(!(request.body as CountBody).preview, state === "close" ? differences : 0),
    ),
});

test("compare previews without recording, then close records the same location and scan list", async () => {
  const { api, user } = await open(counts("close"));
  await user.click(await screen.findByRole("button", { name: "Comparar con lo esperado" }));
  expect(await screen.findByText("Faltan (1)")).toBeDefined();
  expect(screen.getByText("No reconocidas (1)")).toBeDefined();
  await user.click(screen.getByRole("button", { name: "Cerrar conteo" }));
  expect(await screen.findByText("Conteo cerrado. Diferencias registradas: 1.")).toBeDefined();
  const [preview, close] = bodies(api);
  expect(preview?.preview).toBe(true);
  expect(close?.preview).toBe(false);
  expect(close?.scanned_codes).toEqual(["L-1", "XYZ"]);
  expect(close?.location_code).toBe("LOC-1");
});

test("closing is blocked, with the reason, until the current scan list was compared", async () => {
  const { user } = await open(counts("preview"));
  const close = screen.getByRole("button", { name: "Cerrar conteo" });
  expect(
    screen.getAllByText("Compara primero para poder cerrar el conteo.").length,
  ).toBeGreaterThan(0);
  await user.click(screen.getByRole("button", { name: "Comparar con lo esperado" }));
  await screen.findByText("Faltan (1)");
  await user.click(screen.getByRole("button", { name: "Quitar XYZ del conteo" }));
  await waitFor(() => {
    expect(screen.queryByText("Faltan (1)")).toBeNull();
  });
  expect(
    close.getAttribute("aria-disabled") === "true" || (close as HTMLButtonElement).disabled,
  ).toBe(true);
});

test("a closed count with no differences says so", async () => {
  const { user } = await open({
    "POST /api/v1/inventory/location-counts/": (request) =>
      Response.json({
        ...result(!(request.body as CountBody).preview),
        difference_count: 0,
      }),
  });
  await user.click(await screen.findByRole("button", { name: "Comparar con lo esperado" }));
  await screen.findByText("Faltan (1)");
  await user.click(screen.getByRole("button", { name: "Cerrar conteo" }));
  expect(await screen.findByText("Conteo cerrado sin diferencias.")).toBeDefined();
});

test("an unknown location (404) is refused and the location is scanned again", async () => {
  const { user } = await open({
    "POST /api/v1/inventory/location-counts/": () => apiError(404, "not_found"),
  });
  await user.click(await screen.findByRole("button", { name: "Comparar con lo esperado" }));
  expect(await screen.findByText(/No encontramos esa ubicación/)).toBeDefined();
  expect(await screen.findByRole("textbox", { name: "Ubicación" })).toBeDefined();
});
