import type { Schemas } from "@wolbachia/api-client";
import { makeMe } from "../test/fake-api";

export const LIST = "/fleet/motorcycles";
export const GET = "GET /api/v1/motorcycles/";
export const ALLOWED = makeMe({
  permissions: ["motorcycle.read", "motorcycle.manage", "motorcycle.unblock"],
  scope: { centers: { mode: "all", ids: [] }, quadrants: { mode: "none", ids: [] } },
});
export function motorcycle(overrides: Partial<Schemas["Motorcycle"]> = {}): Schemas["Motorcycle"] {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    code: "M-03",
    plate: "TEST-03",
    center: null,
    revision: 0,
    is_blocked: true,
    blocked_reason: "severe_check",
    created_at: "2026-10-01T15:00:00Z",
    created_by: null,
    voided_at: null,
    voided_by: null,
    void_reason_code: "",
    void_reason: "",
    ...overrides,
  };
}
export function pageOf(results = [motorcycle()], count = results.length) {
  return Response.json({ count, next: null, previous: null, results });
}
export function motorcycleDetail(
  overrides: Partial<Schemas["MotorcycleDetail"]> = {},
): Schemas["MotorcycleDetail"] {
  return {
    ...motorcycle(),
    metrics: {
      last_service: null,
      next_service_due_km: null,
      next_service_due_date: null,
      latest_odometer: null,
      latest_efficiency: null,
      efficiency_status: "unavailable",
      due_metric_provenance: {},
    },
    ...overrides,
  };
}
const HISTORY_AUDIT = {
  motorcycle: motorcycle().id,
  created_at: "2026-10-02T15:00:00Z",
  created_by: null,
  voided_at: null,
  voided_by: null,
  void_reason: "",
  void_reason_code: "",
};
export function serviceRecord(
  overrides: Partial<Schemas["ServiceRecord"]> = {},
): Schemas["ServiceRecord"] {
  return {
    ...HISTORY_AUDIT,
    id: "00000000-0000-4000-8000-000000000010",
    kind: "inspection",
    performed_at: "2026-10-02",
    odometer_km: 12500,
    notes: "Synthetic inspection",
    service_interval_km: null,
    service_interval_days: null,
    due_metric_provenance: {},
    ...overrides,
  };
}
export function responsibilityLetter(
  overrides: Partial<Schemas["ResponsibilityLetter"]> = {},
): Schemas["ResponsibilityLetter"] {
  return {
    ...HISTORY_AUDIT,
    id: "00000000-0000-4000-8000-000000000017",
    courier: "00000000-0000-4000-8000-000000000014",
    issued_at: "2026-10-02T14:30:00Z",
    document_reference: "00000000-0000-4000-8000-000000000018",
    notes: "Synthetic responsibility letter",
    ...overrides,
  };
}
export function fuelLoad(overrides: Partial<Schemas["FuelLoad"]> = {}): Schemas["FuelLoad"] {
  return {
    id: "00000000-0000-4000-8000-000000000011",
    event: "00000000-0000-4000-8000-000000000012",
    shift: "00000000-0000-4000-8000-000000000013",
    motorcycle: motorcycle().id,
    courier: "00000000-0000-4000-8000-000000000014",
    litres: "2.000",
    amount: "100.00",
    currency: "MXN",
    odometer_km: 12510,
    receipt_upload_id: null,
    receipt_pending: true,
    is_full_refill: false,
    efficiency_km_l: null,
    efficiency_status: "unavailable",
    threshold_min: null,
    threshold_max: null,
    rule_provenance: {},
    baseline: null,
    provisional: false,
    created_at: HISTORY_AUDIT.created_at,
    created_by: null,
    device_time: "2026-10-02T14:55:00Z",
    server_received_at: HISTORY_AUDIT.created_at,
    rules_version: "synthetic-rules",
    catalog_version: "synthetic-catalog",
    ...overrides,
  };
}
export function fleetFault(overrides: Partial<Schemas["Incident"]> = {}): Schemas["Incident"] {
  return {
    id: "00000000-0000-4000-8000-000000000015",
    motorcycle: motorcycle().id,
    field_event: "00000000-0000-4000-8000-000000000016",
    blocked_reason: "severe_check",
    created_at: HISTORY_AUDIT.created_at,
    created_by: null,
    is_cleared: false,
    cleared_at: null,
    clearance: null,
    ...overrides,
  };
}
export function historyPage(results: unknown[], count = results.length) {
  return Response.json({ count, next: null, previous: null, results });
}
export function evidenceFile() {
  const bytes = Uint8Array.from(
    atob(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j1ioAAAAASUVORK5CYII=",
    ),
    (value) => value.charCodeAt(0),
  );
  const file = new File([bytes], "inspection.png", { type: "image/png" });
  Object.defineProperty(file, "arrayBuffer", {
    value: () => Promise.resolve(bytes.buffer.slice(0)),
  });
  return { file, bytes };
}
