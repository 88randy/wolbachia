import { readText } from "../../db/sql.ts";
import type { SqlExecutor, SqlStatement } from "../../db/sql.ts";
import type { EvidenceIdentity } from "../../attachments/evidence-session.ts";
import type { FuelCaptureSource } from "../fuel/capture-context.ts";
import { IncidentError } from "./domain.ts";

export interface IncidentAuthority {
  readonly guard: SqlStatement;
  readonly signature: string;
  readonly canRead: boolean;
  readonly canCreate: boolean;
  readonly canUpload: boolean;
}
/** Field scope and the accepted profile are one original SQL predicate, not grants inferred from GPS. */
export async function readIncidentAuthority(
  db: SqlExecutor,
  source: FuelCaptureSource,
): Promise<IncidentAuthority> {
  const [row] = await db.query(`SELECT profile.value AS value,
    EXISTS(SELECT 1 FROM json_each(profile.value,'$.permissions') WHERE value='incident.create') AS can_create,
    EXISTS(SELECT 1 FROM json_each(profile.value,'$.permissions') WHERE value='incident.read') AS can_read
    FROM kv profile WHERE profile.key='session_profile'`);
  if (!row) throw new IncidentError("scope");
  const profile = readText(row, "value");
  const guard = {
    sql: `SELECT 1 WHERE EXISTS(${source.guard.sql}) AND EXISTS(SELECT 1 FROM kv WHERE key='session_profile' AND value=?)`,
    params: [...(source.guard.params ?? []), profile],
  };
  return {
    guard,
    signature: JSON.stringify([source.handle.sessionId, source.handle.scopeRevision, profile]),
    canRead: row.can_read === 1,
    canCreate: row.can_create === 1,
    canUpload: source.canUpload,
  };
}

const has = (permission: string) =>
  `EXISTS(SELECT 1 FROM json_each(profile.value,'$.permissions') WHERE value='${permission}')`;
const match = `profile.key='session_profile' AND json_extract(profile.value,'$.issuer')=?
  AND json_extract(profile.value,'$.sessionId')=? AND json_extract(profile.value,'$.userId')=?
  AND json_extract(profile.value,'$.organization.id')=?`;
/**
 * Authority from the signed-in session alone, for reports with no downloaded day context (before
 * the shift opens, after it closes). The accepted profile must belong to the original identity;
 * the guard re-reads that exact profile, so a sign-out or another user aborts the write.
 */
export async function readSessionIncidentAuthority(
  db: SqlExecutor,
  identity: EvidenceIdentity,
): Promise<IncidentAuthority> {
  const params = [
    identity.owner.issuer,
    identity.sessionId,
    identity.owner.userId,
    identity.owner.organizationId,
  ];
  const [row] = await db.query(
    `SELECT profile.value AS value, ${has("incident.create")} AS can_create,
      ${has("incident.read")} AS can_read, ${has("field.upload")} AS can_upload,
      ${has("field_event.sync")} AS can_sync FROM kv profile WHERE ${match}`,
    params,
  );
  if (!row) throw new IncidentError("scope");
  const profile = readText(row, "value");
  return {
    guard: {
      sql: `SELECT 1 FROM kv profile WHERE ${match} AND profile.value=?`,
      params: [...params, profile],
    },
    signature: JSON.stringify([identity.sessionId, null, profile]),
    canRead: row.can_read === 1,
    canCreate: row.can_create === 1 && row.can_sync === 1,
    canUpload: row.can_upload === 1 && row.can_sync === 1,
  };
}
