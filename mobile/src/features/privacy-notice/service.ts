import { ownerKey } from "../../attachments/types.ts";
import type { EvidenceIdentity } from "../../attachments/evidence-session.ts";
import { KV_KEYS, setStatement } from "../../db/kv-store.ts";
import type { KvStore } from "../../db/kv-store.ts";
import type { SyncEngine } from "../../sync/sync-engine.ts";
import { acknowledgmentEvent, consentsOf, isAcknowledgmentRequired, pickNotice } from "./domain.ts";
import type { ServerNotice } from "./domain.ts";
import type { PrivacyNoticeRow } from "./projection-state.ts";
import { PRIVACY_ACK_PREFIX, PRIVACY_NOTICE_PREFIX, parseStoredRows } from "./projection-state.ts";

/** Stand-in version string for an event written before the first snapshot download. */
const NO_SNAPSHOT_VERSION = "none";

interface Dependencies {
  readonly kv: Pick<KvStore, "get" | "valuesWithPrefix">;
  readonly engine: Pick<SyncEngine, "enqueue">;
  readonly current: () => EvidenceIdentity | null;
  readonly uuid: () => string;
  readonly now: () => Date;
}

export interface NoticeGateState {
  readonly notice: PrivacyNoticeRow | null;
  readonly isRequired: boolean;
}

/**
 * Privacy notice gate (ACC-06-G1). Everything is local: the text comes from the bootstrap, the
 * acknowledgment is one outbox event plus the local marker in the SAME atomic write, so the screen
 * unblocks at once, offline too, and the server receives the event when there is signal.
 */
export class PrivacyNoticeService {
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
  #owner(): string | null {
    const identity = this.#deps.current();
    return identity === null ? null : ownerKey(identity.owner);
  }
  async read(locale: string, server: ServerNotice | null): Promise<NoticeGateState> {
    const owner = this.#owner();
    const rows = parseStoredRows(await this.#deps.kv.valuesWithPrefix(PRIVACY_NOTICE_PREFIX));
    const notice = pickNotice(rows, locale);
    if (owner === null || notice === null) return { notice: null, isRequired: false };
    const localVersion = await this.#deps.kv.get(PRIVACY_ACK_PREFIX + owner);
    return { notice, isRequired: isAcknowledgmentRequired({ notice, localVersion, server }) };
  }
  /** Saves the acknowledgment on the phone; resolves once it is saved, never waits for the server. */
  async acknowledge(notice: PrivacyNoticeRow, givenPurposes: ReadonlySet<string>): Promise<void> {
    const owner = this.#owner();
    if (owner === null) throw new Error("No signed-in person to acknowledge the notice.");
    const [rules, catalog] = await Promise.all([
      this.#deps.kv.get(KV_KEYS.rulesVersion),
      this.#deps.kv.get(KV_KEYS.catalogVersion),
    ]);
    const event = acknowledgmentEvent({
      id: this.#deps.uuid(),
      notice,
      consents: consentsOf(notice.purposes, givenPurposes),
      deviceTime: this.#deps.now().toISOString(),
      rulesVersion: rules ?? NO_SNAPSHOT_VERSION,
      catalogVersion: catalog ?? NO_SNAPSHOT_VERSION,
    });
    await this.#deps.engine.enqueue(event, [
      setStatement(PRIVACY_ACK_PREFIX + owner, notice.version),
    ]);
    for (const listener of this.#listeners) listener();
  }
}
