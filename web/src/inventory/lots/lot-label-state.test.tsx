import { screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { openInventory } from "../../test/inventory-api";
import { inventoryLot, inventoryPage } from "../../test/inventory-fixtures";
import "../../test/slow-app-flows";

const ROWS = [
  inventoryLot({
    id: "70000000-0000-4000-8000-0000000000b1",
    code: "L-0101",
    label_state: "unlabeled",
  }),
  inventoryLot({
    id: "70000000-0000-4000-8000-0000000000b2",
    code: "L-0102",
    label_state: "printed",
  }),
  inventoryLot({
    id: "70000000-0000-4000-8000-0000000000b3",
    code: "L-0103",
    label_state: "applied",
  }),
];

test("the lot list shows the label state as text with an icon and filters on the server", async () => {
  const { api } = await openInventory({
    path: "/inventory/lots?label_state=unlabeled%2Cprinted%2Creprinted",
    routes: { "GET /api/v1/lots/": () => Response.json(inventoryPage(ROWS)) },
  });
  expect(await screen.findByText("L-0101")).toBeDefined();
  expect(screen.getByText("Sin etiqueta")).toBeDefined();
  expect(screen.getByText("Impresa")).toBeDefined();
  expect(screen.getByText("Colocada")).toBeDefined();
  expect(screen.getByRole("columnheader", { name: /Etiqueta/ })).toBeDefined();
  const read = api.requests.find((request) => request.path.startsWith("/api/v1/lots/?"));
  expect(new URL(read?.path ?? "", "https://test.invalid").searchParams.get("label_state")).toBe(
    "unlabeled,printed,reprinted",
  );
  expect(screen.getAllByText(/Por etiquetar/).length).toBeGreaterThan(0);
});
