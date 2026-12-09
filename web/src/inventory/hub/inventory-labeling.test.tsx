import { screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { inventoryMe, inventoryPermissions, openInventory } from "../../test/inventory-api";
import { inventoryLot, inventoryPage } from "../../test/inventory-fixtures";

const PENDING = "unlabeled,printed,reprinted";
const UNLABELED = inventoryLot({
  id: "70000000-0000-4000-8000-0000000000a1",
  code: "L-0001",
  label_state: "unlabeled",
});
const PRINTED = inventoryLot({
  id: "70000000-0000-4000-8000-0000000000a2",
  code: "L-0002",
  label_state: "printed",
});

function lots(request: { path: string }) {
  const state = new URL(request.path, "https://test.invalid").searchParams.get("label_state");
  if (state === PENDING) return Response.json(inventoryPage([UNLABELED, PRINTED], 7));
  if (state === "unlabeled") return Response.json(inventoryPage([], 3));
  return Response.json(inventoryPage([inventoryLot()], 12));
}

const labeller = () => inventoryMe({ permissions: [...inventoryPermissions, "lot.label"] });

test("the 'Por etiquetar' stage counts the exact queue and links to the filtered lot list", async () => {
  await openInventory({
    path: "/inventory",
    routes: { "GET /api/v1/lots/": lots },
    me: labeller(),
  });
  const strip = await screen.findByRole("list", { name: "Dónde está el material" });
  expect(within(strip).getByText("Por etiquetar")).toBeDefined();
  const count = await within(strip).findByRole("link", { name: /7/ });
  const url = new URL(count.getAttribute("href") ?? "", "https://test.invalid");
  expect(url.pathname).toBe("/inventory/lots");
  expect(url.searchParams.get("label_state")).toBe(PENDING);
  expect(await within(strip).findByText("Sin imprimir: 3")).toBeDefined();
  expect(
    (await within(strip).findByRole("link", { name: "Lotes sin etiqueta: 3" })).getAttribute(
      "href",
    ),
  ).toContain("label_state=unlabeled");
});

test("five stages never leave one card alone: 3 + 2 until the row fits all five", async () => {
  await openInventory({
    path: "/inventory",
    routes: { "GET /api/v1/lots/": lots },
    me: inventoryMe({
      permissions: [
        ...inventoryPermissions,
        "lot.label",
        "transfer.read",
        "inventory.allocate",
        "inventory.write_off",
      ],
    }),
  });
  const strip = await screen.findByRole("list", { name: "Dónde está el material" });
  expect(within(strip).getAllByRole("listitem")).toHaveLength(5);
  expect(strip.className).toContain("@xl:grid-cols-3");
  expect(strip.className).toContain("@4xl:grid-cols-5");
  expect(strip.className).not.toContain("auto-fit");
});

test("the inbox offers Imprimir for an unlabeled lot and Confirmar for a printed one", async () => {
  await openInventory({
    path: "/inventory",
    routes: { "GET /api/v1/lots/": lots },
    me: labeller(),
  });
  expect(await screen.findByText("L-0001")).toBeDefined();
  const print = screen.getByRole("link", { name: "Imprimir" });
  expect(print.getAttribute("href")).toBe("/inventory/labels?kind=lot&code=L-0001");
  const confirm = screen.getByRole("link", { name: "Confirmar" });
  expect(confirm.getAttribute("href")).toBe("/inventory/labels?kind=lot&code=L-0002");
});

test("without lot.label the stage is hidden and the label queue is never read", async () => {
  const { api } = await openInventory({
    path: "/inventory",
    routes: { "GET /api/v1/lots/": lots },
  });
  const strip = await screen.findByRole("list", { name: "Dónde está el material" });
  expect(within(strip).queryByText("Por etiquetar")).toBeNull();
  expect(api.requests.some((request) => request.path.includes("label_state"))).toBe(false);
});
