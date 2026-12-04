import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import type { Schemas } from "@wolbachia/api-client";
import { openInventory } from "../../test/inventory-api";
import {
  inventoryLot,
  inventoryPage,
  inventorySupply,
  INVENTORY_LOCATION,
} from "../../test/inventory-fixtures";
import {
  allocationMe,
  COURIER_ID,
  RECON_ID,
  reasonRoutes,
  reconciliation,
} from "./allocation-fixtures";
import "../../test/slow-app-flows";

const PIECE = "35700000-0000-4000-8000-000000000005";

function affectedStockRow(input: HTMLElement, lotCode: string, isPiece: boolean) {
  return isPiece
    ? screen.getByText(lotCode, { selector: "span" }).parentElement?.parentElement
    : input.closest("li");
}

test.each([
  {
    language: "es-MX",
    pieceId: PIECE,
    picker: "Repartidor",
    save: "Guardar cambios",
    remove: "Quitar esta pieza de la entrega",
  },
  {
    language: "en",
    pieceId: null,
    picker: "Courier",
    save: "Save changes",
    remove: "Remove line 1",
  },
] as const)(
  "an insufficient-stock revision marks the genuine stock line in $language",
  async (scenario) => {
    const user = userEvent.setup();
    const lot = inventoryLot({
      status: "available",
      supply_version: inventorySupply({
        identity_kind: scenario.pieceId ? "piece" : "lot",
        is_biological: false,
      }),
    });
    const line = {
      id: RECON_ID,
      lot_id: lot.id,
      piece_id: scenario.pieceId,
      unit_version_id: RECON_ID,
      quantity: "1",
    };
    const saved = {
      ...reconciliation([]).assignment,
      origin_id: INVENTORY_LOCATION,
      lines: [line],
    };
    let reject: (reply: Response) => void = () => undefined;
    const rejection = new Promise<Response>((resolve) => {
      reject = resolve;
    });
    const { api } = await openInventory({
      path: "/inventory/assignments/new?date=2026-11-03",
      me: allocationMe(["inventory.allocate"]),
      language: scenario.language,
      routes: {
        ...reasonRoutes(),
        "GET /api/v1/lookups/users/": Response.json(
          inventoryPage([{ id: COURIER_ID, display_name: "Luis", is_courier: true }]),
        ),
        "GET /api/v1/courier-assignments/suggestion/": Response.json({
          status: "unavailable",
          lines: [],
        }),
        "GET /api/v1/courier-assignments/": Response.json(inventoryPage([saved])),
        "GET /api/v1/lots/": Response.json(inventoryPage([lot])),
        [`GET /api/v1/locations/${INVENTORY_LOCATION}/stock/`]: Response.json(
          inventoryPage([
            {
              lot: lot.id,
              piece_id: PIECE,
              piece_code: "P-0005",
              lot_code: lot.code,
              quantity: "1",
              unit: "piece",
              unit_version_id: RECON_ID,
            },
          ]),
        ),
        [`PATCH /api/v1/courier-assignments/${RECON_ID}/`]: () => rejection,
      },
    });
    document.cookie = "csrftoken=test-csrf; path=/";
    await user.selectOptions(
      await screen.findByRole("combobox", { name: scenario.picker }),
      "Luis",
    );
    const input = scenario.pieceId
      ? await screen.findByRole("combobox", { name: "Pieza" })
      : await screen.findByRole("textbox", { name: "Quantity of line 1" });
    if (scenario.pieceId) await user.selectOptions(input, PIECE);
    else {
      await user.clear(input);
      await user.type(input, "2");
    }
    await user.click(screen.getByRole("button", { name: scenario.save }));
    await waitFor(() => {
      expect(api.requests.some((request) => request.method === "PATCH")).toBe(true);
    });
    const body = api.requests.find((request) => request.method === "PATCH")
      ?.body as Schemas["PatchedReviseAssignmentRequest"];
    const submittedLine = body.lines?.[0];
    expect(submittedLine?.id).not.toBe(line.id);
    await act(async () => {
      reject(
        Response.json(
          {
            code: "inventory_state_conflict",
            detail: "Retained stock conflict.",
            blocked_by: [
              {
                reason: "supply_insufficient_stock",
                unblocked_by_role: "warehouse",
                link: "",
                params: {
                  line_id: submittedLine?.id,
                  lot_id: lot.id,
                  piece_id: scenario.pieceId,
                  piece_code: scenario.pieceId ? "P-0005" : null,
                },
              },
            ],
          },
          { status: 409 },
        ),
      );
      await rejection;
    });
    const failure = await screen.findByRole("alert");
    expect(failure.textContent).toContain(lot.code);
    if (scenario.pieceId) expect(failure.textContent).toContain("P-0005");
    expect(failure.textContent).toMatch(
      scenario.pieceId ? /ya no está disponible/ : /no longer has enough stock/,
    );
    const affectedRow = affectedStockRow(input, lot.code, scenario.pieceId !== null);
    expect(affectedRow).toBeDefined();
    expect(within(affectedRow as HTMLElement).getByRole("alert")).toBe(failure);
    expect(screen.queryByText(/Se actualizó la lectura|The data was refreshed/)).toBeNull();
    await user.click(screen.getByRole("button", { name: scenario.remove }));
    expect((await screen.findByRole("alert")).textContent).toMatch(
      /Se actualizó la lectura|The data was refreshed/,
    );
  },
);
