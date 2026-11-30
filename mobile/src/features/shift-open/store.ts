import { KvStore, setStatement, removeStatement } from "../../db/kv-store.ts";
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
  }
  async lastOdometer(code: string): Promise<number | null> {
    const [row] = await this.#db.query(
      `SELECT MAX(CAST(json_extract(payload, '$.odometer_km') AS INTEGER)) AS km
      FROM outbox_event WHERE type IN ('shift.open', 'shift.close') AND
      (json_extract(payload, '$.motorcycle_code') = ? OR shift_id IN
        (SELECT shift_id FROM outbox_event WHERE type = 'shift.open' AND json_extract(payload, '$.motorcycle_code') = ?))`,
      [code.trim(), code.trim()],
    );
    return typeof row?.km === "number" ? row.km : null;
  }
}
