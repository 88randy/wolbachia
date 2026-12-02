import type { FieldEventEnvelope, OutboxEvent } from "../../outbox/outbox-event.ts";
import type { SyncEngine } from "../../sync/sync-engine.ts";
import { departureGate, photoIds, UNAVAILABLE_MAP } from "./domain.ts";
import { EvidenceError } from "../../attachments/types.ts";
import type { Attachments } from "../../attachments/create-attachments.ts";
import type { EvidencePort } from "../ovitrap-check/types.ts";
import type {
  ChecklistCatalog,
  Gate,
  GateInput,
  MapPreparation,
  MapPreparationSource,
  OpenShiftDraft,
  RecoveryDraft,
} from "./domain.ts";
import type { ShiftOpenStore, StoredShift } from "./store.ts";
import type { SqlStatement } from "../../db/sql.ts";
import type { OpenShiftSnapshot } from "./recovery-projection.ts";
import type { ShiftGateFacts } from "./gate-facts.ts";

interface ServiceDeps {
  readonly store: ShiftOpenStore;
  readonly engine: SyncEngine;
  readonly now: () => Date;
  readonly uuid: () => string;
  readonly maps: MapPreparationSource;
  /** Native photo acquisition plus the owned-file journal; without it the odometer photo is unavailable. */
  readonly evidence?: { readonly port: EvidencePort; readonly attachments: Attachments };
  readonly refreshCatalog?: () => Promise<void>;
  readonly refreshOpenShift?: () => Promise<void>;
  /** Runs after the opening is saved on the phone (starts the courier track). */
  readonly onOpened?: () => Promise<void>;
}
export interface ShiftSnapshot extends StoredShift {
  readonly recoveryInput?: Pick<RecoveryDraft, "odometer" | "note">;
  readonly recoveryShift?: OpenShiftSnapshot | null;
  /** Values of the recovery close left in `error`: a retry resends exactly these, so they cannot be edited. */
  readonly recoveryParked?: Pick<RecoveryDraft, "odometer" | "note"> | null;
  readonly locallyClosedAt?: string | null;
  readonly catalog: ChecklistCatalog | null;
  readonly map: MapPreparation | null;
  /** The organization rule: false means a missing offline map only shows a calm note. */
  readonly requiresOfflineMap: boolean;
  readonly gate: Gate | null;
  readonly canDepart: boolean;
  readonly hasOdometerWarning: boolean;
  readonly lastOdometer: number | null;
  /** The motorcycle in use now: the replacement after a change (#389), else the opening one. */
  readonly currentMotorcycle: string;
  /** Odometer the motorcycle in use started this use with (NaN while no draft exists). */
  readonly currentStartKm: number;
  /** The latest local change has a severe check: capture is blocked, but another change is allowed. */
  readonly hasSevereChange?: boolean;
}
function outcomeGate(opening: OutboxEvent | null, gate: Gate | null): Gate | null {
  if (opening?.status === "rejected") return "rejected";
  if (opening?.result?.code === "severe_check") return "severe";
  return gate;
}
function draftGate(draft: OpenShiftDraft | null, facts: Omit<GateInput, "draft">): Gate | null {
  return draft === null ? null : departureGate({ draft, ...facts });
}
function changeGate(facts: ShiftGateFacts, gate: Gate | null): Gate | null {
  return gate === null && facts.hasSevereChange ? "severe" : gate;
}
interface GuardedShift {
  readonly snapshot: ShiftSnapshot;
  readonly guard: SqlStatement;
  readonly recoveryGuard: SqlStatement;
  readonly recoveryOpeningGuard: SqlStatement;
}
function snapshotGate(facts: ShiftGateFacts): Gate | null {
  if (facts.recoveryShift !== null) return "recover";
  if (facts.locallyClosedAt) return "closed";
  const opened = facts.opening !== null;
  const gate = outcomeGate(facts.opening, draftGate(facts.draft, { ...facts, isOpened: opened }));
  return changeGate(facts, gate);
}
/** The motorcycle in use now and the odometer its use started with (a change replaces the opening values). */
function currentUse(facts: ShiftGateFacts) {
  return {
    currentMotorcycle: facts.changedMotorcycle ?? facts.draft?.motorcycle_code ?? "",
    currentStartKm: Number(facts.changedOdometer ?? facts.draft?.odometer_km ?? NaN),
  };
}
function guardedSnapshot(facts: ShiftGateFacts, lastOdometer: number | null): GuardedShift {
  const { guard, recoveryGuard, recoveryOpeningGuard, ...state } = facts;
  const gate = snapshotGate(facts);
  return {
    guard,
    recoveryGuard,
    recoveryOpeningGuard,
    snapshot: {
      ...state,
      gate,
      lastOdometer,
      ...currentUse(facts),
      canDepart: state.opening !== null && gate === null,
      hasOdometerWarning:
        lastOdometer !== null &&
        state.draft !== null &&
        state.draft.odometer_km.trim() !== "" &&
        Number(state.draft.odometer_km) < lastOdometer,
    },
  };
}
function requireRecovery(state: ShiftSnapshot) {
  const { draft, recoveryShift: shift } = state;
  const recovery = draft?.recovery;
  if (
    !draft ||
    !shift ||
    !recovery ||
    recovery.shiftId !== shift.shift_id ||
    !/^\d+$/.test(recovery.odometer) ||
    !Number.isSafeInteger(Number(recovery.odometer))
  )
    throw new Error("A whole nonnegative recovery odometer reading is required.");
  if (Number(recovery.odometer) < shift.current_start_km)
    throw new Error("The closing odometer cannot be below the opening odometer.");
  return { draft, recovery, shift };
}
function recoveryTarget(state: ShiftSnapshot, shiftId: string) {
  const { draft, recoveryShift } = state;
  if (!draft || state.opening || !recoveryShift || recoveryShift.shift_id !== shiftId)
    throw new Error("No matching shift recovery is available.");
  return { draft, recoveryShift };
}
/** One serialized writer for start/edit/commit prevents duplicate drafts and lost keystrokes. DB slot + event UUID arbitrate across instances. */
export class ShiftOpenService {
  readonly #deps: ServiceDeps;
  readonly #listeners = new Set<() => void>();
  #tail: Promise<unknown> = Promise.resolve();
  constructor(deps: ServiceDeps) {
    this.#deps = deps;
  }
  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };
  notifyLocalClose(): void {
    for (const listener of this.#listeners) listener();
  }
  async #saveMap(map: MapPreparation): Promise<void> {
    await this.#deps.store.saveMap(map);
    for (const listener of this.#listeners) listener();
  }
  #write<T>(action: () => Promise<T>): Promise<T> {
    const next = this.#tail.then(action);
    this.#tail = next.catch(() => undefined); // Caller receives rejection; later writes must still run.
    return next;
  }
  async read(): Promise<ShiftSnapshot> {
    return (await this.readWithGuard()).snapshot;
  }
  readWithGuard(): Promise<{ snapshot: ShiftSnapshot; guard: SqlStatement }> {
    return this.#readWithRecovery();
  }
  async #readWithRecovery(): Promise<GuardedShift> {
    const { store } = this.#deps;
    const state = await store.readGateFacts();
    const lastOdometer =
      state.draft === null ? null : await store.lastOdometer(state.draft.motorcycle_code);
    const guarded = guardedSnapshot(state, lastOdometer);
    const parked = state.recoveryShift
      ? await store.parkedRecoveryClose(state.recoveryShift.shift_id)
      : null;
    if (parked === null) return guarded;
    const { odometer_km: km, note } = parked.envelope.payload as {
      odometer_km: number;
      note?: string;
    };
    return {
      ...guarded,
      snapshot: { ...guarded.snapshot, recoveryParked: { odometer: String(km), note: note ?? "" } },
    };
  }
  start(): Promise<ShiftSnapshot> {
    return this.#write(async () => {
      const state = await this.#deps.store.read();
      if (state.draft === null) await this.#deps.store.createDraft(await this.#newDraft());
      else if (state.opening && (await this.#deps.store.readGateFacts()).locallyClosedAt)
        await this.#deps.store.replaceClosedDraft(
          await this.#newDraft(),
          state.opening.envelope.id,
        );
      return this.read();
    });
  }
  /** Only an explicit correction of a server rejection may replace the current slot. */
  restartRejected(): Promise<ShiftSnapshot> {
    return this.#write(async () => {
      const { opening } = await this.#deps.store.read();
      if (opening?.status !== "rejected") return this.read();
      if (opening.result?.code === "shift_already_open") {
        if (!this.#deps.refreshOpenShift) throw new Error("Shift recovery requires bootstrap.");
        await this.#deps.refreshOpenShift();
      }
      await this.#deps.store.replaceRejectedDraft(await this.#newDraft(), opening.envelope.id);
      return this.read();
    });
  }
  /**
   * The server reports another open shift while the phone keeps a sent opening A (#393): archive A
   * and yield the slot so B can be recovered. A's events stay in the outbox; a pending, rejected or
   * closed opening has its own path and is refused here.
   */
  supersede(): Promise<ShiftSnapshot> {
    return this.#write(async () => {
      const { snapshot, guard } = await this.#readWithRecovery();
      const { draft, opening, recoveryShift } = snapshot;
      if (!draft || !recoveryShift || opening?.status !== "sent" || snapshot.locallyClosedAt)
        throw new Error("No sent opening can be superseded.");
      const { store } = this.#deps;
      await store.supersedeOpening(guard, {
        eventId: opening.envelope.id,
        draft,
        serverShiftId: recoveryShift.shift_id,
        next: await this.#newDraft(),
        at: this.#deps.now().toISOString(),
      });
      if ((await store.read()).opening !== null)
        throw new Error("The local opening changed before it could be superseded.");
      for (const listener of this.#listeners) listener();
      return this.read();
    });
  }
  updateRecovery(
    patch: Partial<Pick<RecoveryDraft, "odometer" | "note">> & Pick<RecoveryDraft, "shiftId">,
  ): Promise<ShiftSnapshot> {
    return this.#write(async () => {
      const { snapshot, recoveryGuard } = await this.#readWithRecovery();
      const { draft, recoveryShift } = recoveryTarget(snapshot, patch.shiftId);
      if (snapshot.recoveryParked) return snapshot; // The parked close resends its original values.
      const previous = draft.recovery?.shiftId === recoveryShift.shift_id ? draft.recovery : null;
      await this.#deps.store.saveRecoveryDraft(
        {
          ...draft,
          recovery: {
            closeEventId: await this.#deps.store.recoveryEventId(
              previous?.closeEventId,
              this.#deps.uuid,
            ),
            odometer: previous?.odometer ?? "",
            note: previous?.note ?? "",
            ...patch,
          },
        },
        recoveryGuard,
      );
      return this.read();
    });
  }
  /** An ordinary close commits before the opening wizard continues; the server shift UUID is retained. */
  recover(): Promise<ShiftSnapshot> {
    return this.#write(async () => {
      const { snapshot: state, recoveryGuard } = await this.#readWithRecovery();
      const { draft, recovery, shift } = requireRecovery(state);
      const parked = await this.#deps.store.parkedRecoveryClose(shift.shift_id);
      if (parked) {
        await this.#deps.engine.retryEvent(
          parked.envelope.id,
          this.#deps.store.recoveryStatements(recoveryGuard, {
            openingEventId: draft.openingEventId,
            closedAt: parked.envelope.device_time,
          }),
        );
        return this.read();
      }
      const close = await this.#closeEvent(recovery, shift, state.catalog);
      await this.#deps.engine.enqueue(
        close,
        this.#deps.store.recoveryStatements(recoveryGuard, {
          openingEventId: draft.openingEventId,
          closedAt: close.device_time,
        }),
      );
      return this.read();
    });
  }
  async #closeEvent(
    recovery: RecoveryDraft,
    shift: OpenShiftSnapshot,
    catalog: ChecklistCatalog | null,
  ): Promise<FieldEventEnvelope> {
    return {
      id: await this.#deps.store.recoveryEventId(recovery.closeEventId, this.#deps.uuid),
      type: "shift.close",
      schema_version: 1,
      device_time: this.#deps.now().toISOString(),
      shift_id: shift.shift_id,
      gps: null,
      manual_capture: true,
      voids_event_id: null,
      rules_version: await this.#deps.store.rulesVersion(),
      catalog_version: catalog?.version ?? "",
      payload: {
        odometer_km: Number(recovery.odometer),
        ...(recovery.note.trim() ? { note: recovery.note.trim() } : {}),
      },
    };
  }
  async #newDraft(): Promise<OpenShiftDraft> {
    const catalog = await this.#deps.store.catalog();
    return {
      clientShiftId: this.#deps.uuid(),
      openingEventId: this.#deps.uuid(),
      catalogVersion: catalog?.version ?? "",
      motorcycle_code: "",
      checks: [],
      odometer_km: "",
      photoRefs: [],
      note: "",
      step: "motorcycle",
    };
  }
  update(
    patch: Partial<
      Pick<
        OpenShiftDraft,
        "motorcycle_code" | "checks" | "odometer_km" | "photoRefs" | "note" | "step"
      >
    >,
  ): Promise<ShiftSnapshot> {
    return this.#write(async () => {
      const state = await this.#deps.store.read();
      if (state.draft === null) throw new Error("No shift draft exists.");
      if (state.opening !== null) return this.read();
      const hasChangedMotorcycle =
        patch.motorcycle_code !== undefined &&
        patch.motorcycle_code !== state.draft.motorcycle_code;
      const reset = hasChangedMotorcycle ? { checks: [], photoRefs: [] } : {};
      await this.#deps.store.saveDraft({ ...state.draft, ...patch, ...reset });
      return this.read();
    });
  }
  /** Downloads catalog and rules; readers re-evaluate the departure gate with the new rules. */
  async refreshCatalog(): Promise<void> {
    await this.#deps.refreshCatalog?.();
    for (const listener of this.#listeners) listener();
  }
  prepareMap(): Promise<ShiftSnapshot> {
    return this.#write(async () => {
      const { store, maps } = this.#deps;
      const previous = await store.map();
      await this.#saveMap({ ...(previous ?? UNAVAILABLE_MAP), status: "preparing", error: null });
      let map: MapPreparation;
      try {
        map = await maps.prepare((progress) => this.#saveMap(progress), previous);
      } catch {
        map = {
          ...((await store.map()) ?? UNAVAILABLE_MAP),
          status: "failed",
          error: "preparation_failed",
        };
      }
      await this.#saveMap(map);
      return this.read();
    });
  }
  /**
   * The camera and file copy run outside the write queue (no lock waits for the courier). The file is
   * adopted into the owner-bound journal first; only then is its UUID appended to the unopened draft,
   * and only if the same draft and motorcycle still hold the slot.
   */
  async capturePhoto(signal: AbortSignal): Promise<"captured" | "cancelled" | "unavailable"> {
    const { evidence, store } = this.#deps;
    const { draft, opening } = await store.read();
    if (!evidence) return "unavailable";
    if (draft === null || opening !== null) return "cancelled";
    const context = store.photoContext(draft);
    try {
      const photo = await evidence.attachments.capture.capture(evidence.port, {
        draftId: draft.openingEventId,
        signal,
        assertCurrent: async () => {
          if (!(await store.hasDraftContext(draft))) throw new EvidenceError("stale_context");
        },
        guard: context,
      });
      if (photo === null) return "cancelled";
      const hasPublishedPhoto = await this.#write(async () => {
        await store.addPhoto(draft, photo.id, photo.authority);
        const { draft: current } = await store.read();
        return (
          current?.openingEventId === draft.openingEventId && current.photoRefs.includes(photo.id)
        );
      });
      return hasPublishedPhoto ? "captured" : "cancelled";
    } catch (error) {
      // A stale draft or an aborted request only cancels; anything else (permission, camera) is unavailable.
      return error instanceof EvidenceError || signal.aborted ? "cancelled" : "unavailable";
    }
  }
  /** Reconfirm against the new catalog explicitly; old severe evidence is retained until the courier edits it. */
  confirmCatalog(): Promise<ShiftSnapshot> {
    return this.#write(async () => {
      const { draft, opening } = await this.#deps.store.read();
      const catalog = await this.#deps.store.catalog();
      if (draft === null || opening !== null || catalog === null) return this.read();
      const hasRetiredChecks = draft.checks.some(
        (check) => !catalog.items.some((item) => item.code === check.item),
      );
      if (hasRetiredChecks)
        throw new Error("Captured checklist evidence requires supervisor review; catalog changed.");
      await this.#deps.store.saveDraft({ ...draft, catalogVersion: catalog.version });
      return this.read();
    });
  }
  open(): Promise<ShiftSnapshot> {
    return this.#write(async () => {
      const { snapshot: state, recoveryOpeningGuard } = await this.#readWithRecovery();
      if (state.opening !== null) return state;
      if (state.draft === null) throw new Error("No shift draft exists.");
      if (state.gate !== null && state.gate !== "severe")
        throw new Error(`Departure blocked: ${state.gate}`);
      const event = await this.#event(state.draft, state.catalog);
      await this.#deps.engine.enqueue(event, [
        ...this.#deps.store.openStatements(state.draft, recoveryOpeningGuard),
        ...(await this.#photoBindings(state.draft)),
      ]);
      void this.#deps.onOpened?.();
      return this.read();
    });
  }
  /** Enrolls exactly the declared files with this event in the same transaction; a missing file fails the whole Save. */
  async #photoBindings(draft: OpenShiftDraft): Promise<readonly SqlStatement[]> {
    const evidenceIds = photoIds(draft);
    if (evidenceIds.length === 0) return [];
    const attachments = this.#deps.evidence?.attachments;
    if (!attachments) throw new Error("Odometer photos require the evidence journal.");
    return attachments.store.bindingStatements({
      eventId: draft.openingEventId,
      evidenceIds,
      fence: await attachments.session.capture(),
    });
  }
  async #event(
    draft: OpenShiftDraft,
    catalog: ChecklistCatalog | null,
  ): Promise<FieldEventEnvelope> {
    return {
      id: draft.openingEventId,
      type: "shift.open",
      schema_version: 1,
      device_time: await this.#deps.store.openingTime(this.#deps.now(), draft.openingEventId),
      shift_id: draft.clientShiftId,
      gps: null,
      manual_capture: true,
      voids_event_id: null,
      rules_version: await this.#deps.store.rulesVersion(),
      catalog_version: catalog?.version ?? "",
      payload: {
        motorcycle_code: draft.motorcycle_code.trim(),
        odometer_km: Number(draft.odometer_km),
        checks: draft.checks,
        ...(photoIds(draft).length ? { evidence_ids: photoIds(draft) } : {}),
        ...(draft.note.trim() ? { note: draft.note.trim() } : {}),
      },
    };
  }
}
