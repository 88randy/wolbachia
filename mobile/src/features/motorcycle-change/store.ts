import { KvStore, removeStatement } from "../../db/kv-store.ts";
import type { SqlExecutor, SqlStatement } from "../../db/sql.ts";
import { toOutboxEvent } from "../../outbox/outbox-event.ts";
import type { OutboxEvent } from "../../outbox/outbox-event.ts";
import type { ChangeDraft } from "./domain.ts";

/** One authored draft per phone; it names its shift, so a draft of another shift is never offered. */
export const CHANGE_DRAFT_KEY = "motorcycle_change_draft";

export interface StoredDraft {
  readonly draft: ChangeDraft;
  /** The exact stored text, used to arbitrate concurrent writers. */
  readonly raw: string;
}
export class MotorcycleChangeStore {
  readonly #db: SqlExecutor;
  readonly #kv: KvStore;
  constructor(db: SqlExecutor) {
    this.#db = db;
    this.#kv = new KvStore(db);
  }
  async draft(): Promise<StoredDraft | null> {
    const raw = await this.#kv.get(CHANGE_DRAFT_KEY);
    return raw === null ? null : { raw, draft: JSON.parse(raw) as ChangeDraft };
  }
  /** Write only when the stored draft is still the one the caller read (`null` = none yet). */
  async save(next: ChangeDraft, expectedRaw: string | null): Promise<void> {
    await this.#db.runAtomically([
      expectedRaw === null
        ? {
            sql: "INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            params: [CHANGE_DRAFT_KEY, JSON.stringify(next)],
          }
        : {
            sql: "UPDATE kv SET value = ? WHERE key = ? AND value = ?",
            params: [JSON.stringify(next), CHANGE_DRAFT_KEY, expectedRaw],
          },
    ]);
  }
  remove(): Promise<void> {
    return this.#kv.remove(CHANGE_DRAFT_KEY);
  }
  /** The draft is consumed in the same transaction as the events it produced. */
  consumeStatements(raw: string): readonly SqlStatement[] {
    return [
      {
        sql: `INSERT INTO lifecycle_guard(slot,value) VALUES(1,CASE WHEN EXISTS(SELECT 1 FROM kv WHERE key=? AND value=?) THEN 1 ELSE 0 END)
          ON CONFLICT(slot) DO UPDATE SET value=excluded.value`,
        params: [CHANGE_DRAFT_KEY, raw],
      },
      removeStatement(CHANGE_DRAFT_KEY),
    ];
  }
  async latestChange(shiftId: string): Promise<OutboxEvent | null> {
    const [row] = await this.#db.query(
      "SELECT * FROM outbox_event WHERE type='shift.motorcycle_change' AND shift_id=? ORDER BY seq DESC LIMIT 1",
      [shiftId],
    );
    return row ? toOutboxEvent(row) : null;
  }
  /**
   * The breakdown report saved in the same transaction: inserted just before the change, so it is
   * the event right below it (a lone change has an unrelated event there, never a motorcycle report).
   */
  async pairedIncident(change: OutboxEvent): Promise<OutboxEvent | null> {
    const [row] = await this.#db.query(
      `SELECT * FROM outbox_event WHERE type='incident.report' AND seq=? AND shift_id=?
        AND json_extract(payload,'$.resource_ref.kind')='motorcycle'`,
      [change.seq - 1, change.envelope.shift_id ?? ""],
    );
    return row ? toOutboxEvent(row) : null;
  }
  /**
   * The shift must still be the one the draft saw: same opening, not closed, and nobody else changed
   * the motorcycle. The change's own event is excluded, so the guard still holds after it is inserted.
   */
  shiftGuard(input: {
    readonly openingEventId: string;
    readonly shiftId: string;
    readonly ownEventId: string;
    readonly current: string;
  }): SqlStatement {
    return {
      sql: `SELECT 1 FROM shift_open_state s WHERE s.slot=1 AND s.opening_event_id IS ?
        AND NOT EXISTS (SELECT 1 FROM outbox_event WHERE type='shift.close' AND shift_id=?)
        AND COALESCE(
          (SELECT json_extract(payload,'$.to_motorcycle_code') FROM outbox_event
            WHERE type='shift.motorcycle_change' AND shift_id=? AND local_status<>'rejected' AND id<>?
            ORDER BY seq DESC LIMIT 1),
          (SELECT json_extract(payload,'$.motorcycle_code') FROM outbox_event
            WHERE type='shift.open' AND shift_id=?)) IS ?`,
      params: [
        input.openingEventId,
        input.shiftId,
        input.shiftId,
        input.ownEventId,
        input.shiftId,
        input.current,
      ],
    };
  }
}
