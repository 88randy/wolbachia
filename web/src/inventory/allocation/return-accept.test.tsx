import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { openInventory } from "../../test/inventory-api";
import { inventoryPage } from "../../test/inventory-fixtures";
import {
  INTENT_ID,
  LINE_ID,
  RECON_ID,
  allocationMe,
  reasonRoutes,
  reconciliation,
} from "./allocation-fixtures";
import { returnQuantityBlocker } from "./use-return-accept";
import "../../test/slow-app-flows";

// Upload bytes and verification are owned by transfer-evidence.test.ts; this suite owns wiring.
vi.mock("../transfers/transfer-evidence", () => ({
  uploadTransferEvidence: vi.fn(() => Promise.resolve()),
}));
vi.mock("../../ui/SignaturePad", () => ({
  SignaturePad: ({ onChange }: { onChange: (png: Blob | null) => void }) => (
    <button
      type="button"
      onClick={() => {
        onChange(new Blob(["png"], { type: "image/png" }));
      }}
    >
      Firmar
    </button>
  ),
}));

const DECLARATION = "10700000-0000-4000-8000-000000000011";
const WITH_RETURN = {
  ...reconciliation([{}]),
  pending_returns: [
    {
      declaration_id: DECLARATION,
      destination_id: LINE_ID,
      lot_id: LINE_ID,
      piece_id: null,
      declared: "3",
      remaining: "3",
      declared_at: "2026-11-30T18:00:00Z",
    },
  ],
};

function routes() {
  return {
    ...reasonRoutes(),
    "GET /api/v1/reconciliations/": Response.json(inventoryPage([WITH_RETURN])),
    "GET /api/v1/lots/": Response.json(inventoryPage([])),
    "POST /api/v1/inventory-intents/": Response.json(
      { intent: { id: INTENT_ID } },
      { status: 201 },
    ),
    [`POST /api/v1/reconciliations/${RECON_ID}/returns/accept/`]: Response.json(
      { acceptance: { id: INTENT_ID, declaration_id: DECLARATION, quantity: "2", revision: 4 } },
      { status: 201 },
    ),
  };
}

test("the quantity must be positive and at most what is left to accept", () => {
  expect(returnQuantityBlocker("0", "3")).toBe("allocation.return.blockerQuantity");
  expect(returnQuantityBlocker("abc", "3")).toBe("allocation.return.blockerQuantity");
  expect(returnQuantityBlocker("3.5", "3")).toBe("allocation.return.blockerTooMuch");
  expect(returnQuantityBlocker("2.5", "3")).toBeNull();
});

test("a courier return is accepted from the W16 quick view with the signature and revision", async () => {
  const user = userEvent.setup();
  document.cookie = "csrftoken=test-csrf; path=/";
  const { api } = await openInventory({
    path: `/inventory/reconciliations?peek=${RECON_ID}`,
    me: allocationMe(["inventory.reconcile"]),
    routes: routes(),
  });
  await user.click(await screen.findByRole("button", { name: "Aceptar devolución" }));
  const quantity = screen.getByRole("textbox", { name: "Cantidad recibida" });
  await user.clear(quantity);
  await user.type(quantity, "2");
  await user.click(screen.getByRole("button", { name: "Aceptar en almacén" }));
  expect(api.requests.some((request) => request.path === "/api/v1/inventory-intents/")).toBe(false);
  await user.click(screen.getByRole("button", { name: "Firmar" }));
  await user.click(screen.getByRole("button", { name: "Aceptar en almacén" }));
  await screen.findByText("Devolución aceptada. El material ya está en la ubicación.");
  const intent = api.requests.find((request) => request.path === "/api/v1/inventory-intents/");
  expect(intent?.body).toMatchObject({
    kind: "return_accept",
    declaration_id: DECLARATION,
    quantity: "2",
    expected_revision: 3,
    evidence: [{ role: "signature" }],
  });
  await waitFor(() => {
    expect(api.requests.some((request) => request.path.endsWith("/returns/accept/"))).toBe(true);
  });
});
