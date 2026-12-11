import type { SqlStatement } from "../../db/sql.ts";

/** The downloaded notice lives in the kv table (no schema change): one row per locale. */
export const PRIVACY_NOTICE_PREFIX = "privacy_notice:";
/** Version acknowledged on this phone, per person: `<ownerKey>`. Written with the outbox event. */
export const PRIVACY_ACK_PREFIX = "privacy_notice_ack:";

export interface PrivacyNoticeRow {
  readonly version: string;
  readonly locale: string;
  readonly body: string;
  readonly purposes: readonly string[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Defensive reader: a malformed row is a notice not shown, never a crash. */
export function readNoticeRow(raw: unknown): PrivacyNoticeRow | null {
  if (!isRecord(raw)) return null;
  const { version, locale, body, purposes } = raw;
  if (typeof version !== "string" || version === "") return null;
  if (typeof locale !== "string" || locale === "") return null;
  if (typeof body !== "string" || body === "") return null;
  if (!Array.isArray(purposes) || !purposes.every((code) => typeof code === "string")) return null;
  return { version, locale, body, purposes: purposes as string[] };
}

/**
 * A full bootstrap replaces the rows. An older server without the section leaves them alone; an
 * empty section means the organization has no notice, so the stored rows go.
 */
export function privacyNoticeBundleStatements(body: unknown): readonly SqlStatement[] {
  const rows = isRecord(body) ? body.privacy_notice : undefined;
  if (!Array.isArray(rows)) return [];
  const statements: SqlStatement[] = [clearPrivacyNoticeProjection];
  for (const raw of rows) {
    const row = readNoticeRow(raw);
    if (row === null) continue;
    statements.push({
      sql: "INSERT INTO kv(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
      params: [PRIVACY_NOTICE_PREFIX + row.locale, JSON.stringify(row)],
    });
  }
  return statements;
}

/** Only the downloaded text goes on sign-out; the local acknowledgment stays with its event. */
export const clearPrivacyNoticeProjection: SqlStatement = {
  sql: `DELETE FROM kv WHERE key GLOB '${PRIVACY_NOTICE_PREFIX}*'`,
};

export function parseStoredRows(values: readonly string[]): readonly PrivacyNoticeRow[] {
  return values.flatMap((value) => {
    try {
      const row = readNoticeRow(JSON.parse(value));
      return row === null ? [] : [row];
    } catch {
      return [];
    }
  });
}
