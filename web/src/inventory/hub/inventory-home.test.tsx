import { screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { inventoryMe, inventoryPermissions, openInventory } from "../../test/inventory-api";
import { inventoryPage } from "../../test/inventory-fixtures";

const TRANSFER = { id: "70000000-0000-4000-8000-000000000001", code: "T-0042" };

function transfers(request: { path: string }) {
  const state = new URL(request.path, "https://test.invalid").searchParams.get("state");
  const rows = state === "dispatched" ? [{ ...TRANSFER, created_at: "2026-11-30T10:00:00Z" }] : [];
  return Response.json(inventoryPage(rows, rows.length));
}

const routes = {
  "GET /api/v1/transfers/": transfers,
  "GET /api/v1/discrepancies/": () => Response.json(inventoryPage([], 3)),
};

test("the inventory home shows the flow strip, its exception badge and the pending inbox", async () => {
  await openInventory({
    path: "/inventory",
    routes,
    me: inventoryMe({
      permissions: [...inventoryPermissions, "transfer.read", "discrepancy.read"],
    }),
  });
  const strip = await screen.findByRole("list", { name: "Dónde está el material" });
  expect(within(strip).getByText("En almacén")).toBeDefined();
  expect(within(strip).getByText("En camino")).toBeDefined();
  expect(within(strip).getByText("traslados")).toBeDefined();
  expect(await within(strip).findByRole("link", { name: "Diferencias abiertas: 3" })).toBeDefined();
  expect(await screen.findByText("T-0042")).toBeDefined();
  expect(screen.getByRole("link", { name: "Recibir" }).getAttribute("href")).toBe(
    "/inventory/transfers/T-0042",
  );
});

test("a stage the profile cannot read is hidden and never fetched", async () => {
  const { api } = await openInventory({ path: "/inventory", routes });
  const strip = await screen.findByRole("list", { name: "Dónde está el material" });
  expect(within(strip).getAllByRole("listitem")).toHaveLength(1);
  expect(within(strip).getByText("En almacén")).toBeDefined();
  expect(within(strip).queryByText("En camino")).toBeNull();
  expect(within(strip).queryByText("Con repartidores")).toBeNull();
  expect(api.requests.some((request) => request.path.startsWith("/api/v1/transfers/"))).toBe(false);
  expect(await screen.findByText("Todo al día")).toBeDefined();
});

test("a readable stage whose source does not exist yet shows a dash with the reason", async () => {
  await openInventory({
    path: "/inventory",
    routes: {
      ...routes,
      "GET /api/v1/courier-assignments/": () => Response.json(inventoryPage([], 5)),
    },
    me: inventoryMe({ permissions: [...inventoryPermissions, "inventory.allocate"] }),
  });
  const strip = await screen.findByRole("list", { name: "Dónde está el material" });
  expect(within(strip).getByText("Con repartidores")).toBeDefined();
  const returns = within(strip).getByRole("button", {
    name: "Devoluciones por aceptar: todavía no se consultan desde aquí.",
  });
  expect(returns.textContent).toBe("—");
});
