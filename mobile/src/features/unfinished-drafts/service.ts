import type { SqlExecutor } from "../../db/sql.ts";
import { readInteger, readText } from "../../db/sql.ts";
import { FuelStore } from "../fuel/store.ts";
import { IncidentStore } from "../incidents/store.ts";
import { LifecycleStore } from "../ovitrap-lifecycle/store.ts";
import { ReleaseStore } from "../releases/store.ts";
import { SampleStore } from "../samples/store.ts";
import { ReceiptStore } from "../supply-receipt/store.ts";
import { describeDraft } from "./describe-draft.ts";
import { UNFINISHED_DRAFTS } from "./sql.ts";
import type { DraftKind, UnfinishedDraft } from "./types.ts";

interface Dependencies {
  readonly db: SqlExecutor;
  /** The capture's own discard of its stale draft (rebinds its in-memory buffer too). */
  readonly discardOvitrap: (eventId: string) => Promise<unknown>;
}

export class DraftNotDiscardableError extends Error {}

/** Lists the drafts that never became a record and discards one through its own repository. */
export class UnfinishedDraftsService {
  readonly #deps: Dependencies;
  readonly #discard: Readonly<
    Record<Exclude<DraftKind, "shiftOpen">, (id: string) => Promise<unknown>>
  >;

  constructor(deps: Dependencies) {
    this.#deps = deps;
    const { db } = deps;
    this.#discard = {
      ovitrap: deps.discardOvitrap,
      lifecycle: (id) => new LifecycleStore(db).discardDraft(id),
      supplyReceipt: (id) => new ReceiptStore(db).discardDraft(id),
      fuel: (id) => new FuelStore(db).discardDraft(id),
      incident: (id) => new IncidentStore(db).discardDraft(id),
      release: (id) => new ReleaseStore(db).discardDraft(id),
      sample: (id) => new SampleStore(db).discardDraft(id),
    };
  }

  async list(): Promise<readonly UnfinishedDraft[]> {
    const rows = await this.#deps.db.query(UNFINISHED_DRAFTS);
    return rows.map((row) =>
      describeDraft(
        readText(row, "kind") as DraftKind,
        readText(row, "draft"),
        readInteger(row, "is_locked") === 1,
      ),
    );
  }

  /** Only a listed, unlocked draft goes; a draft that has meanwhile become a record is not listed, so it is never touched. */
  async discard(kind: DraftKind, id: string): Promise<void> {
    const draft = (await this.list()).find((entry) => entry.kind === kind && entry.id === id);
    if (draft === undefined || draft.keepReason !== null || kind === "shiftOpen")
      throw new DraftNotDiscardableError("This draft cannot be discarded.");
    await this.#discard[kind](id);
  }
}
