import type { OutboxEvent } from "../../outbox/outbox-event.ts";
import type { SqlStatement } from "../../db/sql.ts";
import type { FieldEventEnvelope } from "../../outbox/outbox-event.ts";
import type { SyncEngine } from "../../sync/sync-engine.ts";
import type { IncidentService } from "../incidents/service.ts";
import { captureShiftId } from "../ovitrap-check/shift-authorization.ts";
import type { ChecklistCatalog } from "../shift-open/domain.ts";
import type { ShiftOpenService, ShiftSnapshot } from "../shift-open/service.ts";
import type { ShiftOpenStore } from "../shift-open/store.ts";
import { eventInsertStatement } from "../../outbox/outbox-repository.ts";
import { requireGuard } from "../supply-receipt/store.ts";
import { changeEvent, isBreakdown, saveIssue } from "./domain.ts";
import type { ChangeDraft, ChangeIssue } from "./domain.ts";
import type { MotorcycleChangeStore } from "./store.ts";

export type ChangeErrorCode = "shift" | "stale" | "catalog" | "invalid";
export class ChangeError extends Error {
  readonly code: ChangeErrorCode;
  readonly issue: ChangeIssue | null;
  constructor(code: ChangeErrorCode, issue: ChangeIssue | null = null) {
    super(code);
    this.name = "ChangeError";
    this.code = code;
    this.issue = issue;
  }
}

interface Dependencies {
  readonly store: MotorcycleChangeStore;
  readonly shiftStore: Pick<ShiftOpenStore, "lastOdometer" | "rulesVersion">;
  readonly shiftOpen: Pick<ShiftOpenService, "readWithGuard" | "subscribe">;
  readonly incidents: Pick<IncidentService, "saveWith">;
  readonly engine: Pick<SyncEngine, "enqueue">;
  readonly now: () => Date;
  readonly uuid: () => string;
}
export type ChangePatch = Partial<
  Omit<ChangeDraft, "shiftId" | "changeEventId" | "fromCode" | "startedAt">
>;

export interface ChangeState {
  /** True while the shift allows capture: the only time a change can start or be saved. */
  readonly canChange: boolean;
  /** The open shift, even when capture is blocked; null with no shift. */
  readonly shiftId: string | null;
  /** The motorcycle in use now and the odometer its current use started with. */
  readonly current: string;
  readonly startKm: number;
  readonly catalog: ChecklistCatalog | null;
  readonly draft: ChangeDraft | null;
  /** Highest kilometers the phone knows for the chosen replacement. */
  readonly lastKm: number | null;
  /** The latest change of this shift as the outbox holds it, and the report saved with it. */
  readonly change: OutboxEvent | null;
  readonly incident: OutboxEvent | null;
}

/** One serialized writer; the stored raw draft arbitrates between instances and restarts. */
export class MotorcycleChangeService {
  readonly #deps: Dependencies;
  #tail: Promise<unknown> = Promise.resolve();
  readonly #listeners = new Set<() => void>();
  constructor(deps: Dependencies) {
    this.#deps = deps;
  }
  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    const stop = this.#deps.shiftOpen.subscribe(listener);
    return () => {
      this.#listeners.delete(listener);
      stop();
    };
  };
  #write<T>(action: () => Promise<T>): Promise<T> {
    const next = this.#tail.then(async () => {
      const result = await action();
      for (const listener of this.#listeners) listener();
      return result;
    });
    this.#tail = next.catch(() => undefined);
    return next;
  }
  async read(): Promise<ChangeState> {
    return (await this.#read()).state;
  }
  async #read() {
    const { snapshot } = await this.#deps.shiftOpen.readWithGuard();
    const shiftId = openShiftId(snapshot);
    const stored = await this.#deps.store.draft();
    const own = stored?.draft.shiftId === shiftId ? stored : null;
    const state = await this.#stateOf(snapshot, shiftId, own?.draft ?? null);
    return { state, openingEventId: snapshot.opening?.envelope.id ?? "", raw: own?.raw ?? null };
  }
  async #stateOf(
    snapshot: ShiftSnapshot,
    shiftId: string | null,
    draft: ChangeDraft | null,
  ): Promise<ChangeState> {
    const change = shiftId ? await this.#deps.store.latestChange(shiftId) : null;
    return {
      canChange: canChange(snapshot, shiftId),
      shiftId,
      current: snapshot.currentMotorcycle,
      startKm: snapshot.currentStartKm,
      catalog: snapshot.catalog,
      draft,
      lastKm: await this.#lastKm(draft),
      change,
      incident: change ? await this.#deps.store.pairedIncident(change) : null,
    };
  }
  #lastKm(draft: ChangeDraft | null): Promise<number | null> {
    return draft?.toCode ? this.#deps.shiftStore.lastOdometer(draft.toCode) : Promise.resolve(null);
  }
  /** Begins (or resumes) the draft of the open shift. A draft pinned to an older motorcycle is replaced. */
  start(): Promise<ChangeState> {
    return this.#write(async () => {
      const { state } = await this.#read();
      if (!state.canChange || state.shiftId === null) throw new ChangeError("shift");
      if (state.draft?.fromCode === state.current) return state;
      await this.#deps.store.save(
        {
          shiftId: state.shiftId,
          changeEventId: this.#deps.uuid(),
          startedAt: this.#deps.now().toISOString(),
          fromCode: state.current,
          reasonCode: "",
          note: "",
          toCode: "",
          fromOdometer: "",
          toOdometer: "",
          checks: [],
          reportIncident: false,
          step: "reason",
        },
        (await this.#deps.store.draft())?.raw ?? null,
      );
      return (await this.#read()).state;
    });
  }
  update(patch: ChangePatch): Promise<ChangeState> {
    return this.#write(async () => {
      const { state, raw } = await this.#read();
      if (state.draft === null || raw === null) throw new ChangeError("stale");
      // Choosing another replacement invalidates the checklist done for the first one.
      const isOtherReplacement = patch.toCode !== undefined && patch.toCode !== state.draft.toCode;
      const reset = isOtherReplacement && patch.checks === undefined ? { checks: [] } : {};
      await this.#deps.store.save({ ...state.draft, ...patch, ...reset }, raw);
      return (await this.#read()).state;
    });
  }
  discard(): Promise<void> {
    return this.#write(() => this.#deps.store.remove());
  }
  /**
   * Saves the change on the phone. For a breakdown with a report chosen, the report is stored in
   * the same transaction (`incidentDraftId` is the incident draft the form edited); each event
   * keeps its own server result.
   */
  save(incidentDraftId?: string): Promise<void> {
    return this.#write(async () => {
      const plan = await this.#plan();
      if (!plan.withReport) await this.#deps.engine.enqueue(plan.event, plan.consume);
      else if (incidentDraftId === undefined) throw new ChangeError("invalid");
      else await this.#saveWithReport(plan, incidentDraftId);
    });
  }
  /** Everything that can refuse a save, before anything is written. */
  async #plan() {
    const { state, openingEventId, raw } = await this.#read();
    const { draft, catalog } = state;
    if (!state.canChange || draft === null || raw === null || catalog === null)
      throw new ChangeError("shift");
    if (draft.fromCode !== state.current) throw new ChangeError("stale");
    const issue = saveIssue({ draft, catalog, current: state.current, startKm: state.startKm });
    if (issue !== null) throw new ChangeError("invalid", issue);
    const event = changeEvent({
      draft,
      catalog,
      rulesVersion: await this.#deps.shiftStore.rulesVersion(),
      deviceTime: this.#deps.now().toISOString(),
    });
    const guard = this.#deps.store.shiftGuard({
      openingEventId,
      shiftId: draft.shiftId,
      ownEventId: event.id,
      current: state.current,
    });
    const consume = [requireGuard(guard), ...this.#deps.store.consumeStatements(raw)];
    const from = catalog.motorcycles?.find((option) => option.code === draft.fromCode);
    return {
      event,
      consume,
      startedAt: draft.startedAt,
      withReport: isBreakdown(draft) && draft.reportIncident,
      fromId: from?.id,
    };
  }
  #saveWithReport(
    plan: {
      startedAt: string;
      event: FieldEventEnvelope;
      consume: readonly SqlStatement[];
      fromId: string | undefined;
    },
    incidentDraftId: string,
  ): Promise<void> {
    if (plan.fromId === undefined) throw new ChangeError("catalog");
    const insert = eventInsertStatement(plan.event, this.#deps.now().toISOString());
    return this.#deps.incidents.saveWith(
      { statements: [insert, ...plan.consume], notBefore: plan.startedAt },
      { kind: "motorcycle", id: plan.fromId },
      incidentDraftId,
    );
  }
}
/** Capture is open, or the only block is a severe replacement (the courier may change again). */
function canChange(snapshot: ShiftSnapshot, shiftId: string | null): boolean {
  if (captureShiftId(snapshot) !== "") return true;
  return shiftId !== null && snapshot.gate === "severe" && snapshot.hasSevereChange === true;
}
/** The open, not locally closed shift, or null. */
function openShiftId(snapshot: ShiftSnapshot): string | null {
  return snapshot.opening && !snapshot.locallyClosedAt
    ? (snapshot.draft?.clientShiftId ?? null)
    : null;
}
