import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Schemas } from "@wolbachia/api-client";
import { expect, test } from "vitest";
import { openInventory } from "../../test/inventory-api";
import {
  inventoryPage,
  INVENTORY_LOCATION,
  INVENTORY_LOT,
  INVENTORY_TIME,
} from "../../test/inventory-fixtures";
import { allocationMe, BAG_ID, COURIER_ID, RECON_ID, reasonRoutes } from "./allocation-fixtures";
import "../../test/slow-app-flows";

const AUDIT = {
  id: RECON_ID,
  date: "2026-11-03",
  reason_code: "expired",
  reason: "Synthetic expired material",
  created_at: INVENTORY_TIME,
  created_by: COURIER_ID,
  owner_id: COURIER_ID,
  rpbi_upload_id: null,
  is_voided: false,
};
const LOT_WRITE_OFF: Schemas["LotWriteOffRead"] = {
  ...AUDIT,
  kind: "lot",
  lot_id: INVENTORY_LOT,
  location_id: INVENTORY_LOCATION,
  piece_id: null,
  unit_version_id: RECON_ID,
  quantity: "1",
};
const BAG_WRITE_OFF: Schemas["BagDisposalRead"] = {
  ...AUDIT,
  kind: "bag",
  bag_id: BAG_ID,
  reading_id: RECON_ID,
  source_event_id: RECON_ID,
  collector_id: COURIER_ID,
  dependency_proof: {},
};

test.each([
  ["es-MX", "lot", "la cantidad vuelve a las existencias de Synthetic store"],
  ["en", "lot", "the quantity returns to stock at Synthetic store"],
  ["es-MX", "bag", "solo se corrige el registro; la bolsa sigue dada de baja"],
  ["en", "bag", "only the record is corrected; the bag remains disposed"],
] as const)(
  "%s void dialog explains the consequence for %s",
  async (language, kind, consequence) => {
    const row = kind === "lot" ? LOT_WRITE_OFF : BAG_WRITE_OFF;
    const user = userEvent.setup();
    await openInventory({
      path: "/inventory/write-offs",
      me: allocationMe(["inventory.write_off", "bag.dispose"]),
      language,
      routes: {
        ...reasonRoutes(),
        "GET /api/v1/write-offs/": Response.json(inventoryPage([row])),
        [`GET /api/v1/bags/${BAG_ID}/`]: Response.json({ code: "B-SYNTHETIC" }),
      },
    });
    await user.click(
      await screen.findByRole("button", {
        name: language === "es-MX" ? "Más opciones" : "More options",
      }),
    );
    await user.click(
      await screen.findByRole("menuitem", {
        name: language === "es-MX" ? "Anular baja" : "Void write-off",
      }),
    );
    const dialog = await screen.findByRole("dialog");
    expect(await within(dialog).findByText(consequence, { exact: false })).toBeDefined();
  },
);
