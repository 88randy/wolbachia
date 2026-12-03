import { ownerKey } from "../../attachments/types.ts";
import type { EvidenceIdentity } from "../../attachments/evidence-session.ts";
import { removeStatement, setStatement } from "../../db/kv-store.ts";
import type { SqlExecutor, SqlStatement } from "../../db/sql.ts";
import { readText } from "../../db/sql.ts";
import { toOutboxEvent } from "../../outbox/outbox-event.ts";
import type { OutboxEvent } from "../../outbox/outbox-event.ts";
import type { SyncEngine } from "../../sync/sync-engine.ts";
import { requireIncidentGuard } from "../incidents/store.ts";
import { BLANK_FORM, CommunityError, communityEvent, readCachedOptions } from "./domain.ts";
import type { CommunityDraft, CommunityOptions, CommunityState, LocalIncident } from "./types.ts";

const INCIDENT_LIMIT = 20;

export interface CommunityShift {
  readonly id: string | null;
  readonly guard: SqlStatement;
}
interface Dependencies {
  readonly db: SqlExecutor;
  readonly engine: Pick<SyncEngine, "enqueue">;
  readonly current: () => EvidenceIdentity | null;
  readonly canCapture: () => boolean;
  readonly shift: () => Promise<CommunityShift>;
  /** Online only: the activity types, the courier's blocks and the rules version. */
  readonly download: () => Promise<CommunityOptions>;
  readonly uuid: () => string;
  readonly now: () => Date;
}

/**
 * Aggregate community activity (P25). The form works from the downloaded copy, the draft lives on
 * the phone while it is typed, and saving is one local write: event and draft cleanup commit
 * together. Nothing here waits for the server.
 */
export class CommunityService {
  readonly #deps: Dependencies;
  readonly #listeners = new Set<() => void>();
  constructor(deps: Dependencies) {
    this.#deps = deps;
  }
  subscribe = (listener: () => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };
  #owner(): string {
    const identity = this.#deps.current();
    if (identity === null || !this.#deps.canCapture()) throw new CommunityError("scope");
    return ownerKey(identity.owner);
  }
  async #value(key: string): Promise<string | null> {
    const [row] = await this.#deps.db.query("SELECT value FROM kv WHERE key=?", [key]);
    return row ? readText(row, "value") : null;
  }
  async #incidents(): Promise<readonly LocalIncident[]> {
    const rows = await this.#deps.db.query(
      `SELECT id,device_time FROM outbox_event WHERE type='incident.report'
        AND local_status<>'rejected' ORDER BY seq DESC LIMIT ${String(INCIDENT_LIMIT)}`,
    );
    return rows.map((row) => ({
      id: readText(row, "id"),
      deviceTime: readText(row, "device_time"),
    }));
  }
  /** The saved draft or a blank one with a fresh event id. The stored copy is never trusted blindly. */
  async read(): Promise<CommunityState> {
    const owner = this.#owner();
    const [options, draft, incidents] = await Promise.all([
      this.#value(`community_options:${owner}`).then(readCachedOptions),
      this.#value(`community_draft:${owner}`),
      this.#incidents(),
    ]);
    const saved = draft === null ? null : (JSON.parse(draft) as CommunityDraft | null);
    return {
      options,
      incidents,
      draft: saved ?? { ...BLANK_FORM, eventId: this.#deps.uuid() },
    };
  }
  /** Best effort: a failed download keeps the previous copy. Throws so the screen can say so. */
  async refresh(): Promise<void> {
    const owner = this.#owner();
    const options = await this.#deps.download();
    if (this.#owner() !== owner) throw new CommunityError("scope");
    await this.#deps.db.runAtomically([
      setStatement(`community_options:${owner}`, JSON.stringify(options)),
    ]);
    this.#publish();
  }
  async saveDraft(draft: CommunityDraft): Promise<void> {
    const owner = this.#owner();
    await this.#deps.db.runAtomically([
      setStatement(`community_draft:${owner}`, JSON.stringify(draft)),
    ]);
  }
  /** Validates against the downloaded copy and commits the event and the draft cleanup atomically. */
  async submit(draft: CommunityDraft): Promise<string> {
    const owner = this.#owner();
    const options = readCachedOptions(await this.#value(`community_options:${owner}`));
    if (options === null) throw new CommunityError("options_unavailable");
    const [incidents, shift] = await Promise.all([this.#incidents(), this.#deps.shift()]);
    const event = communityEvent({
      draft,
      options,
      incidentIds: incidents.map((incident) => incident.id),
      shiftId: shift.id,
      deviceTime: this.#deps.now().toISOString(),
    });
    if (this.#owner() !== owner) throw new CommunityError("scope");
    await this.#deps.engine.enqueue(event, [
      requireIncidentGuard(shift.guard),
      removeStatement(`community_draft:${owner}`),
    ]);
    this.#publish();
    return event.id;
  }
  /** The saved event with its sync status, so "saved", "received" and "in review" stay separate. */
  async event(id: string): Promise<OutboxEvent | null> {
    const [row] = await this.#deps.db.query("SELECT * FROM outbox_event WHERE id=?", [id]);
    return row ? toOutboxEvent(row) : null;
  }
  #publish(): void {
    for (const listener of this.#listeners) listener();
  }
}
