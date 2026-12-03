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

const RECONCILIATION = {
  id: "70000000-0000-4000-8000-000000000009",
  assignment: { date: "2026-11-30" },
  pending_returns: [{ declaration_id: "d1", declared_at: "2026-11-30T18:00:00Z" }],
};

test("returns to accept badge the couriers stage and open the W16 quick view (issue 445)", async () => {
  const { api } = await openInventory({
    path: "/inventory",
    routes: {
      ...routes,
      "GET /api/v1/courier-assignments/": () => Response.json(inventoryPage([], 5)),
      "GET /api/v1/reconciliations/": () => Response.json(inventoryPage([RECONCILIATION], 2)),
    },
    me: inventoryMe({
      permissions: [...inventoryPermissions, "inventory.allocate", "inventory.reconcile"],
    }),
  });
  const strip = await screen.findByRole("list", { name: "Dónde está el material" });
  const badge = await within(strip).findByRole("link", { name: "Devoluciones por aceptar: 2" });
  expect(badge.getAttribute("href")).toBe("/inventory/reconciliations?pending_returns=true");
  const accept = await screen.findByRole("link", { name: "Aceptar" });
  expect(accept.getAttribute("href")).toContain("peek=70000000-0000-4000-8000-000000000009");
  const read = api.requests.find((request) => request.path.startsWith("/api/v1/reconciliations/"));
  expect(read?.path).toContain("pending_returns=true");
});

test("without the reconcile permission the returns are neither read nor badged", async () => {
  const { api } = await openInventory({
    path: "/inventory",
    routes: {
      ...routes,
      "GET /api/v1/courier-assignments/": () => Response.json(inventoryPage([], 5)),
    },
    me: inventoryMe({ permissions: [...inventoryPermissions, "inventory.allocate"] }),
  });
  const strip = await screen.findByRole("list", { name: "Dónde está el material" });
  expect(within(strip).getByText("Con repartidores")).toBeDefined();
  expect(within(strip).queryByRole("link", { name: /Devoluciones por aceptar/ })).toBeNull();
  expect(api.requests.some((request) => request.path.startsWith("/api/v1/reconciliations/"))).toBe(
    false,
  );
});
