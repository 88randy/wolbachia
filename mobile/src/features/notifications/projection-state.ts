import type { SqlStatement } from "../../db/sql.ts";
import { readNotice } from "./notice-contract.ts";
import type { Notice } from "./notice-contract.ts";

/** Downloaded notices live in the kv table (no schema change): one row per notification id. */
export const NOTICE_PREFIX = "notice:";

/** The server row is stored as received (`raw`) and read again with the same defensive reader. */
interface Stored {
  readonly sequence: number;
  readonly raw: unknown;
}

interface Upsert {
  readonly raw: unknown;
  readonly notice: Notice;
  readonly sequence: number;
  readonly isBootstrap: boolean;
}

function upsert({ raw, notice, sequence, isBootstrap }: Upsert): SqlStatement {
  const value: Stored = { sequence, raw };
  return {
    sql: `INSERT INTO kv(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value
      WHERE ? OR json_extract(excluded.value,'$.sequence')>json_extract(kv.value,'$.sequence')`,
    params: [NOTICE_PREFIX + notice.id.toLowerCase(), JSON.stringify(value), isBootstrap ? 1 : 0],
  };
}

function section(body: unknown): readonly unknown[] | null {
  if (typeof body !== "object" || body === null) return null;
  const rows = (body as Record<string, unknown>).notifications;
  return Array.isArray(rows) ? (rows as unknown[]) : null;
}

/** A full bootstrap replaces the list; an older server without the section leaves it alone. */
export function noticeBundleStatements(body: unknown): readonly SqlStatement[] {
  const rows = section(body);
  if (rows === null) return [];
  const statements: SqlStatement[] = [{ sql: `DELETE FROM kv WHERE key GLOB '${NOTICE_PREFIX}*'` }];
  for (const raw of rows) {
    const notice = readNotice(raw);
    if (notice !== null) statements.push(upsert({ raw, notice, sequence: 0, isBootstrap: true }));
  }
  return statements;
}

/** A change page upserts by id; a stale or repeated sequence never overwrites a newer row. */
export function noticeChangeStatements(body: unknown): readonly SqlStatement[] {
  const rows = section(body);
  if (rows === null) return [];
  const statements: SqlStatement[] = [];
  for (const entry of rows) {
    if (typeof entry !== "object" || entry === null) continue;
    const change = entry as Record<string, unknown>;
    const notice = change.action === "upsert" ? readNotice(change.data) : null;
    const sequence = change.sequence;
    if (notice !== null && typeof sequence === "number" && notice.id === change.resource_id) {
      statements.push(upsert({ raw: change.data, notice, sequence, isBootstrap: false }));
    }
  }
  return statements;
}

export const clearNoticeProjection: SqlStatement = {
  sql: `DELETE FROM kv WHERE key GLOB '${NOTICE_PREFIX}*'`,
};

function parseOne(value: string): Notice | null {
  try {
    return readNotice((JSON.parse(value) as Stored).raw);
  } catch {
    return null; // A corrupt row is a hint lost, not a crash.
  }
}

/** Newest first; unreadable stored rows are skipped. */
export function parseStoredNotices(values: readonly string[]): readonly Notice[] {
  return values
    .map(parseOne)
    .filter((notice): notice is Notice => notice !== null)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}
