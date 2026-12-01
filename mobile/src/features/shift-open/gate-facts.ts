import type { SqlExecutor, SqlRow, SqlStatement } from "../../db/sql.ts";
import { readOptionalText } from "../../db/sql.ts";
import { toOutboxEvent } from "../../outbox/outbox-event.ts";
import { readRequiresOfflineMap } from "./catalog-snapshot.ts";
import type { ChecklistCatalog, MapPreparation, OpenShiftDraft } from "./domain.ts";
import type { StoredShift } from "./store.ts";
import { OPEN_SHIFT_KEY, readOpenShift } from "./recovery-projection.ts";
import type { OpenShiftSnapshot } from "./recovery-projection.ts";

export const SHIFT_CATALOG_KEY = "shift_open_catalog";
export const SHIFT_MAP_KEY = "shift_open_map";
const SOURCE = `FROM (SELECT 1) singleton
  LEFT JOIN shift_open_state s ON s.slot=1
  LEFT JOIN outbox_event e ON e.id=json_extract(s.draft,'$.openingEventId')
  LEFT JOIN kv c ON c.key='${SHIFT_CATALOG_KEY}'
  LEFT JOIN kv m ON m.key='${SHIFT_MAP_KEY}'
  LEFT JOIN kv r ON r.key='shift_open_rules'
  LEFT JOIN kv p ON p.key='session_profile'
  LEFT JOIN kv q ON q.key='${OPEN_SHIFT_KEY}'`;
const RECOVERY_ID = "json_extract(q.value,'$.snapshot.shift_id')";
const RECOVERY_CLOSE = `(SELECT id FROM outbox_event WHERE type='shift.close' AND shift_id=${RECOVERY_ID}
  AND local_status IN ('pending','sending','sent') ORDER BY seq LIMIT 1)`;
/** The replacement of the latest non-rejected local change: the motorcycle in use now (#389). */
const LATEST_CHANGE = (
  field: string,
) => `(SELECT CAST(json_extract(ch.payload,'$.${field}') AS TEXT)
  FROM outbox_event ch WHERE ch.type='shift.motorcycle_change' AND ch.shift_id=e.shift_id
  AND ch.local_status<>'rejected' ORDER BY ch.seq DESC LIMIT 1)`;
/** "1" when the latest non-rejected change has a severe check or the server answered `severe_check`. */
const CHANGE_SEVERE = `(SELECT CASE WHEN ch.result_code='severe_check' OR EXISTS(SELECT 1
  FROM json_each(ch.payload,'$.to_checks') c WHERE json_extract(c.value,'$.result')='severe')
  THEN '1' ELSE '0' END FROM outbox_event ch WHERE ch.type='shift.motorcycle_change'
  AND ch.shift_id=e.shift_id AND ch.local_status<>'rejected' ORDER BY ch.seq DESC LIMIT 1)`;
const FACTS = [
  ["s.draft", "shift_draft"],
  ["s.opening_event_id", "state_opening_id"],
  ["e.id", "opening_id"],
  ["e.local_status", "opening_status"],
  ["e.result_code", "opening_result_code"],
  ["c.value", "gate_catalog"],
  ["m.value", "gate_map"],
  ["r.value", "gate_rules"],
  ["q.value", "recovery_projection"],
  ["p.value", "recovery_profile"],
  [RECOVERY_CLOSE, "recovery_close_id"],
  [LATEST_CHANGE("to_motorcycle_code"), "changed_motorcycle"],
  [LATEST_CHANGE("to_odometer_km"), "changed_odometer"],
  [CHANGE_SEVERE, "changed_severe"],
  [
    "(SELECT device_time FROM outbox_event closing WHERE closing.type='shift.close' AND closing.shift_id=e.shift_id ORDER BY closing.seq LIMIT 1)",
    "locally_closed_at",
  ],
] as const;

export interface ShiftGateFacts extends StoredShift {
  readonly recoveryShift: OpenShiftSnapshot | null;
  readonly recoveryGuard: SqlStatement;
  readonly recoveryOpeningGuard: SqlStatement;
  readonly catalog: ChecklistCatalog | null;
  readonly map: MapPreparation | null;
  readonly requiresOfflineMap: boolean;
  readonly guard: SqlStatement;
  readonly locallyClosedAt: string | null;
  /** Code the courier changed to during this shift, or null when still on the opening motorcycle. */
  readonly changedMotorcycle: string | null;
  /** Starting odometer the courier entered for that replacement. */
  readonly changedOdometer: string | null;
  /** The replacement has a severe check: it blocks capture like a severe opening. */
  readonly hasSevereChange: boolean;
}
/** One durable read supplies both the existing gate's inputs and their original CAS guard. */
export async function readShiftGateFacts(db: SqlExecutor): Promise<ShiftGateFacts> {
  const columns = FACTS.map(([column, alias]) => `${column} AS ${alias}`).join(",");
  const [row] = await db.query(`SELECT e.*,${columns} ${SOURCE}`);
  if (!row) throw new Error("Shift gate snapshot unavailable.");
  return {
    draft: parseSaved(readOptionalText(row, "shift_draft")) as OpenShiftDraft | null,
    opening: readOptionalText(row, "opening_id") === null ? null : toOutboxEvent(row),
    catalog: parseSaved(readOptionalText(row, "gate_catalog")) as ChecklistCatalog | null,
    map: parseSaved(readOptionalText(row, "gate_map")) as MapPreparation | null,
    requiresOfflineMap: readRequiresOfflineMap(parseSaved(readOptionalText(row, "gate_rules"))),
    guard: originalGuard(row),
    locallyClosedAt: readOptionalText(row, "locally_closed_at"),
    changedMotorcycle: readOptionalText(row, "changed_motorcycle"),
    changedOdometer: readOptionalText(row, "changed_odometer"),
    hasSevereChange: readOptionalText(row, "changed_severe") === "1",
    recoveryShift: recoveryShift(row),
    ...recoveryGuards(row),
  };
}
function recoveryGuards(row: SqlRow) {
  return {
    recoveryGuard: {
      sql: `SELECT 1 ${SOURCE} WHERE q.value IS ? AND p.value IS ? AND s.draft IS ? AND s.opening_event_id IS ?`,
      params: [
        readOptionalText(row, "recovery_projection"),
        readOptionalText(row, "recovery_profile"),
        readOptionalText(row, "shift_draft"),
        readOptionalText(row, "state_opening_id"),
      ],
    },
    recoveryOpeningGuard: {
      sql: `SELECT 1 ${SOURCE} WHERE q.value IS ? AND p.value IS ? AND ${RECOVERY_CLOSE} IS ?`,
      params: [
        readOptionalText(row, "recovery_projection"),
        readOptionalText(row, "recovery_profile"),
        readOptionalText(row, "recovery_close_id"),
      ],
    },
  };
}
function recoveryShift(row: SqlRow): OpenShiftSnapshot | null {
  const projection = parseSaved(readOptionalText(row, "recovery_projection")) as Record<
    string,
    unknown
  > | null;
  const profile = parseSaved(readOptionalText(row, "recovery_profile")) as Record<
    string,
    unknown
  > | null;
  if (projection === null || profile === null) return null;
  if (
    !projection.hydrated ||
    !matchesOwner(projection, profile) ||
    readOptionalText(row, "recovery_close_id") !== null
  )
    return null;
  const snapshot = readOpenShift(projection.snapshot);
  return snapshot?.shift_id === row.shift_id ? null : snapshot;
}
function matchesOwner(
  projection: Record<string, unknown>,
  profile: Record<string, unknown>,
): boolean {
  const organization = profile.organization as { readonly id?: unknown } | undefined;
  return (
    ["issuer", "userId", "sessionId"].every((key) => projection[key] === profile[key]) &&
    projection.organizationId === organization?.id
  );
}
function parseSaved(value: string | null): unknown {
  return value === null ? null : JSON.parse(value);
}
function originalGuard(row: SqlRow): SqlStatement {
  return {
    sql: `SELECT 1 ${SOURCE} WHERE ${FACTS.map(([column]) => `${column} IS ?`).join(" AND ")}`,
    params: FACTS.map(([, alias]) => readOptionalText(row, alias)),
  };
}
