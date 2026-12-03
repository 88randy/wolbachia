import type { Schemas } from "@wolbachia/api-client";
import type { Page, Route } from "@playwright/test";
import { mockApi } from "./mock-api";
import { makeMe, makeVoidReasonItems } from "../../src/test/fake-api";
import {
  inventoryLocation,
  inventoryLot,
  inventoryPage,
  inventorySupply,
  INVENTORY_LOCATION,
  INVENTORY_LOT,
  INVENTORY_TIME,
} from "../../src/test/inventory-fixtures";
const COURIER_ID = "35700000-0000-4000-8000-000000000003";
const DISCREPANCY_ID = "35700000-0000-4000-8000-000000000004";
const LINE_ID = "35700000-0000-4000-8000-000000000005";
const RECON_ID = "35700000-0000-4000-8000-000000000006";
export const PIECE_ID = "35700000-0000-4000-8000-000000000001";
export const PIECE_CODE = "P-0001";
/** The picker option text: code, lot and unit; the UUID is never shown. */
export const PIECE_LABEL = "P-0001 · LOT-01 · piece";
export const WRITE_OFF_ID = "35700000-0000-4000-8000-000000000002";
export const DISCREPANCY_CODE = "SD-0001";
export const VOID_REASON = "Synthetic duplicate warehouse record";
const VOID_AUTHOR = "Synthetic warehouse supervisor";
const DAY = "2026-11-03";
const PERMISSIONS = [
  "inventory.allocate",
  "inventory.reconcile",
  "inventory.write_off",
  "bag.dispose",
  "lot.read",
  "location.read",
  "discrepancy.read",
  "user.lookup",
];
const RESOURCES = [
  "lots",
  "locations",
  "lookups/users",
  "catalogs/void-reason/items",
  "courier-assignments",
  "reconciliations",
  "write-offs",
  "supply-discrepancies",
];
const SUGGESTION: Schemas["SupplySuggestion"] = {
  status: "unavailable",
  date: DAY,
  courier_id: COURIER_ID,
  lines: [],
};

const PIECE_LOT = inventoryLot({
  status: "available",
  missing_fields: [],
  supply_version: inventorySupply({ is_biological: false, identity_kind: "piece" }),
});
const STOCK: Schemas["Stock"] = {
  lot: INVENTORY_LOT,
  lot_code: PIECE_LOT.code,
  supply: PIECE_LOT.supply,
  piece_id: PIECE_ID,
  piece_code: PIECE_CODE,
  quantity: "1",
  unit: "piece",
  unit_version_id: PIECE_LOT.supply_version_id,
  source_ids: [],
};
const ASSIGNMENT: Schemas["SupplyAssignmentRead"] = {
  id: RECON_ID,
  courier_id: COURIER_ID,
  origin_id: INVENTORY_LOCATION,
  date: DAY,
  shift_id: null,
  revision: 1,
  version_id: RECON_ID,
  planning_proof: {},
  lines: [
    {
      id: LINE_ID,
      lot_id: INVENTORY_LOT,
      piece_id: PIECE_ID,
      piece_code: PIECE_CODE,
      unit_version_id: PIECE_LOT.supply_version_id,
      quantity: "1",
    },
  ],
};

function writeOff(): Schemas["LotWriteOffRead"] {
  return {
    id: WRITE_OFF_ID,
    kind: "lot",
    lot_id: INVENTORY_LOT,
    location_id: INVENTORY_LOCATION,
    piece_id: PIECE_ID,
    quantity: "1",
    unit_version_id: PIECE_LOT.supply_version_id,
    owner_id: COURIER_ID,
    date: DAY,
    reason_code: "expired",
    reason: "Synthetic expired stock record",
    rpbi_upload_id: null,
    created_at: INVENTORY_TIME,
    created_by: COURIER_ID,
    is_voided: false,
    voided_at: null,
    voided_by: null,
    voided_by_name: null,
    void_reason_code: null,
    void_reason: null,
  };
}

/** Synthetic B10 facts only; backend suites own ledger effects and authorization. */
export class AllocationMock {
  readonly reads: string[] = [];
  readonly writes: {
    path: string;
    method: string;
    body: unknown;
    headers: Record<string, string>;
  }[] = [];
  assignment: Schemas["SupplyAssignmentRead"] | null = null;
  loss = writeOff();
  shouldConflict = true;

  private frame(): Schemas["SupplyReconciliation"] {
    return {
      id: RECON_ID,
      revision: 3,
      frame_id: RECON_ID,
      discrepancy_id: DISCREPANCY_ID,
      discrepancy_code: DISCREPANCY_CODE,
      justification_ids: [],
      assignment: ASSIGNMENT,
      frame: {
        assignment_id: RECON_ID,
        lines: [
          {
            assignment_line_id: LINE_ID,
            plan_revision: 1,
            planned: "1",
            credited: "1",
            used: "0",
            returned: "0",
            shrinkage: "0",
            difference: "1",
            delivery_variance: null,
          },
        ],
      },
    };
  }

  private discrepancy(): Schemas["SupplyDiscrepancyRead"] {
    return {
      id: DISCREPANCY_ID,
      code: DISCREPANCY_CODE,
      status: "closed",
      reconciliation_id: RECON_ID,
      assignment_id: RECON_ID,
      frame_id: RECON_ID,
      reasons: [{ assignment_line_id: LINE_ID, reason: "unexplained_difference" }],
      created_at: INVENTORY_TIME,
      closed_at: INVENTORY_TIME,
    };
  }

  private listWriteOffs(query: URLSearchParams) {
    return inventoryPage(
      this.loss.is_voided && query.get("include_voided") !== "true" ? [] : [this.loss],
    );
  }

  private read(url: URL): unknown {
    this.reads.push(url.href);
    const rows: Record<string, () => unknown> = {
      "/api/v1/lots/": () => inventoryPage([PIECE_LOT]),
      "/api/v1/locations/": () => inventoryPage([inventoryLocation()]),
      [`/api/v1/locations/${INVENTORY_LOCATION}/stock/`]: () => inventoryPage([STOCK]),
      "/api/v1/lookups/users/": () =>
        inventoryPage([{ id: COURIER_ID, display_name: "Luis", is_courier: true }]),
      "/api/v1/catalogs/void-reason/items/": () => inventoryPage(makeVoidReasonItems()),
      "/api/v1/courier-assignments/": () => inventoryPage(this.assignment ? [this.assignment] : []),
      "/api/v1/courier-assignments/suggestion/": () => SUGGESTION,
      "/api/v1/reconciliations/": () => inventoryPage([this.frame()]),
      "/api/v1/write-offs/": () => this.listWriteOffs(url.searchParams),
      "/api/v1/supply-discrepancies/": () => inventoryPage([this.discrepancy()]),
      [`/api/v1/supply-discrepancies/${DISCREPANCY_ID}/`]: () => this.discrepancy(),
    };
    const read = rows[url.pathname];
    if (!read) throw new Error("Unhandled allocation read: " + url.pathname);
    return read();
  }

  private createAssignment(route: Route) {
    if (this.shouldConflict) {
      this.shouldConflict = false;
      return route.fulfill({ status: 409, json: { code: "inventory_state_conflict", params: {} } });
    }
    const body = route.request().postDataJSON() as Schemas["CreateAssignmentRequest"];
    this.assignment = {
      ...this.frame().assignment,
      courier_id: body.courier_id,
      origin_id: body.origin_id,
      date: body.date,
      lines: body.lines,
    };
    return route.fulfill({ status: 201, json: { assignment: this.assignment } });
  }

  private voidWriteOff(route: Route) {
    const body = route.request().postDataJSON() as Schemas["VoidWriteOffRequest"];
    this.loss = {
      ...this.loss,
      is_voided: true,
      voided_at: INVENTORY_TIME,
      voided_by: COURIER_ID,
      voided_by_name: VOID_AUTHOR,
      void_reason_code: body.reason_code,
      void_reason: body.reason,
    };
    return route.fulfill({ json: { write_off: this.loss } });
  }

  handle = (route: Route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === "GET") return route.fulfill({ json: this.read(url) });
    this.writes.push({
      path: url.pathname,
      method: request.method(),
      body: request.postDataJSON() as unknown,
      headers: request.headers(),
    });
    if (url.pathname === "/api/v1/courier-assignments/") return this.createAssignment(route);
    if (url.pathname === `/api/v1/write-offs/${WRITE_OFF_ID}/void/`)
      return this.voidWriteOff(route);
    throw new Error("Unhandled allocation write: " + url.pathname);
  };
}

export async function installAllocationApi(page: Page) {
  await page.addInitScript(() => {
    document.cookie = "csrftoken=e2e-csrf; path=/";
    localStorage.setItem("wolbachia.organization", "norte");
  });
  await mockApi(page, {
    me: makeMe({
      permissions: PERMISSIONS,
      scope: { centers: { mode: "all", ids: [] }, quadrants: { mode: "all", ids: [] } },
    }),
  });
  const server = new AllocationMock();
  for (const resource of RESOURCES) await page.route(`**/api/v1/${resource}/**`, server.handle);
  return server;
}
