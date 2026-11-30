import type { Schemas } from "@wolbachia/api-client";
import { removeStatement, setStatement } from "../../db/kv-store.ts";
import type { SqlExecutor, SqlStatement } from "../../db/sql.ts";
import { readCaptureContext } from "../ovitrap-lifecycle/capture-context-contract.ts";
import type { CaptureTransportHandle } from "../ovitrap-lifecycle/capture-context-contract.ts";
import type { CaptureObservation } from "../ovitrap-lifecycle/capture-context-contract.ts";
import { readRecord, readUuid, readNonempty } from "../ovitrap-lifecycle/contract-readers.ts";

export type OpenShiftSnapshot = Schemas["OpenShiftSnapshot"];
export const OPEN_SHIFT_KEY = "open_shift_projection";
export const clearOpenShift = removeStatement(OPEN_SHIFT_KEY);
export const invalidateOpenShift = setStatement(OPEN_SHIFT_KEY, '{"hydrated":false}');

/** Optional metadata is additive; malformed present metadata never authorizes an opening. */
export function readOpenShift(value: unknown): OpenShiftSnapshot | null {
  if (value === null || value === undefined) return null;
  const row = readRecord(value);
  if (
    typeof row.current_start_km !== "number" ||
    !Number.isSafeInteger(row.current_start_km) ||
    row.current_start_km < 0 ||
    !Number.isFinite(Date.parse(readNonempty(row.opened_at_device)))
  )
    throw new Error("Malformed open shift snapshot.");
  return {
    shift_id: readUuid(row.shift_id),
    code: readNonempty(row.code),
    motorcycle_code: readNonempty(row.motorcycle_code),
    opened_at_device: readNonempty(row.opened_at_device),
    current_start_km: row.current_start_km,
  };
}
/** The existing projection transaction binds this private snapshot to its transport owner. */
export function openShiftStatements(
  body: unknown,
  handle: CaptureTransportHandle | null,
  source: "bootstrap" | "changes",
): readonly SqlStatement[] {
  const observed = readCaptureContext({ body, handle, source });
  if (observed.state !== "observed") return [invalidateOpenShift];
  const metadata = openShiftObservation(body, observed),
    next = JSON.stringify(metadata);
  if (source === "bootstrap") return [setStatement(OPEN_SHIFT_KEY, next)];
  return [
    {
      sql: `UPDATE kv SET value=? WHERE key=? AND json_extract(value,'$.hydrated')=1
    AND json_extract(value,'$.issuer')=? AND json_extract(value,'$.userId')=?
    AND json_extract(value,'$.organizationId')=? AND json_extract(value,'$.sessionId')=?
    AND json_extract(value,'$.scopeRevision')=?`,
      params: [
        next,
        OPEN_SHIFT_KEY,
        metadata.issuer,
        metadata.userId,
        metadata.organizationId,
        metadata.sessionId,
        metadata.scopeRevision,
      ],
    },
  ];
}
function openShiftObservation(
  body: unknown,
  observed: Extract<CaptureObservation, { state: "observed" }>,
) {
  const binding = observed.binding;
  return {
    hydrated: true,
    snapshot: readOpenShift(readRecord(body).open_shift),
    issuer: binding.owner.issuer,
    userId: binding.owner.userId,
    organizationId: binding.owner.organizationId,
    sessionId: binding.sessionId,
    scopeRevision: observed.context.scope_revision,
  };
}
export async function needsOpenShiftBootstrap(db: SqlExecutor): Promise<boolean> {
  const rows = await db.query(
    "SELECT 1 FROM kv WHERE key=? AND json_extract(value,'$.hydrated')=1",
    [OPEN_SHIFT_KEY],
  );
  return rows.length === 0;
}
