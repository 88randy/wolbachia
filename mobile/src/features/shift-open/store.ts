import { KvStore, setStatement, removeStatement } from "../../db/kv-store.ts";
import { rememberCallContacts } from "../../db/call-contacts.ts";
import type { SqlExecutor, SqlStatement } from "../../db/sql.ts";
import { readText } from "../../db/sql.ts";
import { toOutboxEvent } from "../../outbox/outbox-event.ts";
import type { OutboxEvent } from "../../outbox/outbox-event.ts";
import type { ChecklistCatalog, MapPreparation, OpenShiftDraft } from "./domain.ts";
import {
  readShiftGateFacts,
  SHIFT_CATALOG_KEY as CATALOG_KEY,
  SHIFT_MAP_KEY as MAP_KEY,
} from "./gate-facts.ts";
import type { ShiftGateFacts } from "./gate-facts.ts";

export interface StoredShift {
  readonly draft: OpenShiftDraft | null;
  readonly opening: OutboxEvent | null;
}
/** One durable slot owns both the draft and its eventual local shift. A rejected opening can yield to a new draft; its outbox evidence remains. */
export class ShiftOpenStore {
  readonly #db: SqlExecutor;
  readonly #kv: KvStore;
  constructor(db: SqlExecutor) {
    this.#db = db;
    this.#kv = new KvStore(db);
  }
  async read(): Promise<StoredShift> {
    const [row] = await this.#db.query(
      "SELECT draft, opening_event_id FROM shift_open_state WHERE slot = 1",
    );
    if (!row) return { draft: null, opening: null };
    const draft = JSON.parse(readText(row, "draft")) as OpenShiftDraft;
    const [event] = await this.#db.query("SELECT * FROM outbox_event WHERE id = ?", [
      draft.openingEventId,
    ]);
    return { draft, opening: event === undefined ? null : toOutboxEvent(event) };
  }
  readGateFacts(): Promise<ShiftGateFacts> {
    return readShiftGateFacts(this.#db);
  }
  async createDraft(draft: OpenShiftDraft): Promise<void> {
    await this.#db.runAtomically([
      {
        sql: "INSERT OR IGNORE INTO shift_open_state(slot, draft) VALUES (1, ?)",
        params: [JSON.stringify(draft)],
      },
    ]);
  }
  /** Compare the original event and its terminal rejection atomically, including across service instances. */
  async replaceRejectedDraft(draft: OpenShiftDraft, rejectedEventId: string): Promise<void> {
    await this.#db.runAtomically([
      {
        sql: `UPDATE shift_open_state SET draft = ?, opening_event_id = NULL
          WHERE slot = 1 AND opening_event_id = ? AND EXISTS
          (SELECT 1 FROM outbox_event WHERE id = ? AND local_status = 'rejected')`,
        params: [JSON.stringify(draft), rejectedEventId, rejectedEventId],
      },
    ]);
  }
  /** A closed shift yields to a new opening; its events stay in the outbox. */
  async replaceClosedDraft(draft: OpenShiftDraft, closedOpeningEventId: string): Promise<void> {
    await this.#db.runAtomically([
      {
        sql: `UPDATE shift_open_state SET draft = ?, opening_event_id = NULL
          WHERE slot = 1 AND opening_event_id = ? AND EXISTS
          (SELECT 1 FROM outbox_event o JOIN outbox_event c ON c.type = 'shift.close' AND c.shift_id = o.shift_id
            WHERE o.id = ?)`,
        params: [JSON.stringify(draft), closedOpeningEventId, closedOpeningEventId],
      },
    ]);
  }
  /** One transaction archives the sent opening, then yields its slot; the guard pins the facts that were read. */
  async supersedeOpening(
    guard: SqlStatement,
    change: {
      readonly eventId: string;
      readonly draft: OpenShiftDraft;
      readonly serverShiftId: string;
      readonly next: OpenShiftDraft;
      readonly at: string;
    },
  ): Promise<void> {
    const { eventId, draft, serverShiftId, at } = change;
    await this.#db.runAtomically([
      {
        sql: `INSERT INTO shift_superseded SELECT ?, ?, ?, ? WHERE EXISTS(${guard.sql})`,
        params: [eventId, JSON.stringify(draft), serverShiftId, at, ...(guard.params ?? [])],
      },
      {
        sql: `UPDATE shift_open_state SET draft = ?, opening_event_id = NULL
          WHERE slot = 1 AND opening_event_id = ?
          AND EXISTS (SELECT 1 FROM shift_superseded WHERE opening_event_id = ?)`,
        params: [JSON.stringify(change.next), eventId, eventId],
      },
    ]);
  }
  /** The slot still holds this unopened draft for this motorcycle: the only context a photo may join. */
  photoContext(draft: OpenShiftDraft): SqlStatement {
    return {
      sql: `SELECT 1 FROM shift_open_state WHERE slot = 1 AND opening_event_id IS NULL
        AND json_extract(draft, '$.openingEventId') = ? AND json_extract(draft, '$.motorcycle_code') = ?`,
      params: [draft.openingEventId, draft.motorcycle_code],
    };
  }
  /** Appends the adopted file to the CURRENT draft JSON, never overwriting concurrent edits. */
  async addPhoto(draft: OpenShiftDraft, id: string, authority: SqlStatement): Promise<void> {
    const context = this.photoContext(draft);
    await this.#db.runAtomically([
      {
        sql: `UPDATE shift_open_state SET draft = json_insert(draft, '$.photoRefs[#]', ?)
          WHERE slot = 1 AND opening_event_id IS NULL AND EXISTS(${context.sql}) AND EXISTS(${authority.sql})`,
        params: [id, ...(context.params ?? []), ...(authority.params ?? [])],
      },
    ]);
  }
  async hasDraftContext(draft: OpenShiftDraft): Promise<boolean> {
    const { sql, params } = this.photoContext(draft);
    return (await this.#db.query(sql, params)).length > 0;
  }
  async saveDraft(draft: OpenShiftDraft): Promise<void> {
    await this.#db.runAtomically([
      {
        sql: "UPDATE shift_open_state SET draft = ? WHERE slot = 1 AND opening_event_id IS NULL",
        params: [JSON.stringify(draft)],
      },
    ]);
  }
  openStatements(draft: OpenShiftDraft, guard: SqlStatement): readonly SqlStatement[] {
    return [
      {
        sql: `UPDATE shift_open_state SET draft = (SELECT ? WHERE EXISTS(${guard.sql})), opening_event_id = ? WHERE slot = 1 AND opening_event_id IS NULL`,
        params: [JSON.stringify(draft), ...(guard.params ?? []), draft.openingEventId],
      },
      removeStatement("shift_recovery_boundary"),
    ];
  }
  recoveryStatements(
    guard: SqlStatement,
    boundary: { readonly openingEventId: string; readonly closedAt: string },
  ): readonly SqlStatement[] {
    return [
      {
        sql: `INSERT INTO kv(key,value) VALUES('shift_recovery_boundary',
      (SELECT ? WHERE EXISTS(${guard.sql}))) ON CONFLICT(key) DO UPDATE SET value=excluded.value`,
        params: [JSON.stringify(boundary), ...(guard.params ?? [])],
      },
    ];
  }
  async saveRecoveryDraft(draft: OpenShiftDraft, guard: SqlStatement): Promise<void> {
    await this.#db.runAtomically([
      {
        sql: `UPDATE shift_open_state SET draft=(SELECT ? WHERE EXISTS(${guard.sql}))
      WHERE slot=1 AND opening_event_id IS NULL`,
        params: [JSON.stringify(draft), ...(guard.params ?? [])],
      },
    ]);
  }
  async recoveryEventId(previous: string | undefined, uuid: () => string): Promise<string> {
    if (!previous) return uuid();
    const [row] = await this.#db.query("SELECT local_status FROM outbox_event WHERE id=?", [
      previous,
    ]);
    return row?.local_status === "rejected" || row?.local_status === "in_review"
      ? uuid()
      : previous;
  }
  async parkedRecoveryClose(shiftId: string): Promise<OutboxEvent | null> {
    const [row] = await this.#db.query(
      "SELECT * FROM outbox_event WHERE type='shift.close' AND shift_id=? AND local_status='error' ORDER BY seq LIMIT 1",
      [shiftId],
    );
    return row ? toOutboxEvent(row) : null;
  }
  async openingTime(now: Date, openingEventId: string): Promise<string> {
    const saved = await this.#kv.get("shift_recovery_boundary");
    const boundary =
      saved === null ? null : (JSON.parse(saved) as { openingEventId: string; closedAt: string });
    const previous =
      boundary?.openingEventId === openingEventId ? Date.parse(boundary.closedAt) + 1 : 0;
    return new Date(Math.max(now.getTime(), previous)).toISOString();
  }
  async catalog(): Promise<ChecklistCatalog | null> {
    const value = await this.#kv.get(CATALOG_KEY);
    return value === null ? null : (JSON.parse(value) as ChecklistCatalog);
  }
  async saveCatalog(catalog: ChecklistCatalog): Promise<void> {
    await this.#db.runAtomically([setStatement(CATALOG_KEY, JSON.stringify(catalog))]);
  }
  async map(): Promise<MapPreparation | null> {
    const value = await this.#kv.get(MAP_KEY);
    return value === null ? null : (JSON.parse(value) as MapPreparation);
  }
  async saveMap(map: MapPreparation): Promise<void> {
    await this.#kv.set(MAP_KEY, JSON.stringify(map));
  }
  async rulesVersion(): Promise<string> {
    const saved = await this.#kv.get("shift_open_rules");
    return saved === null ? "" : (JSON.parse(saved) as { version: string }).version;
  }
  async saveRules(snapshot: { readonly version: string }): Promise<void> {
    await this.#kv.set("shift_open_rules", JSON.stringify(snapshot));
    await rememberCallContacts(this.#kv, snapshot);
  }
  /** Highest odometer the phone knows for a motorcycle; a close counts for the motorcycle in use at that moment (#389). */
  async lastOdometer(code: string): Promise<number | null> {
    const km = (type: string, field: string, match: string) =>
      `SELECT CAST(json_extract(payload, '$.${field}') AS INTEGER) AS km FROM outbox_event
        WHERE type = '${type}' AND ${match}`;
    const [row] = await this.#db.query(
      `SELECT MAX(km) AS km FROM (
        ${km("shift.open", "odometer_km", "json_extract(payload, '$.motorcycle_code') = ?")}
        UNION ALL ${km("shift.motorcycle_change", "from_odometer_km", "local_status <> 'rejected' AND json_extract(payload, '$.from_motorcycle_code') = ?")}
        UNION ALL ${km("shift.motorcycle_change", "to_odometer_km", "local_status <> 'rejected' AND json_extract(payload, '$.to_motorcycle_code') = ?")}
        UNION ALL SELECT CAST(json_extract(c.payload, '$.odometer_km') AS INTEGER) FROM outbox_event c
          WHERE c.type = 'shift.close' AND ? = COALESCE(
            (SELECT json_extract(ch.payload, '$.to_motorcycle_code') FROM outbox_event ch
              WHERE ch.type = 'shift.motorcycle_change' AND ch.shift_id = c.shift_id AND ch.local_status <> 'rejected'
              ORDER BY ch.seq DESC LIMIT 1),
            (SELECT json_extract(o.payload, '$.motorcycle_code') FROM outbox_event o
              WHERE o.type = 'shift.open' AND o.shift_id = c.shift_id))
      )`,
      [code.trim(), code.trim(), code.trim(), code.trim()],
    );
    return typeof row?.km === "number" ? row.km : null;
  }
}
