import { OutboxWriteError } from "../../outbox/outbox-repository.ts";
import type { OpenShiftDraft, RecoveryDraft } from "./domain.ts";
import type { ShiftOpenService, ShiftSnapshot } from "./service.ts";
import { recoveryInput } from "./recovery-input.ts";
export type DraftPatch = Partial<
  Pick<OpenShiftDraft, "motorcycle_code" | "checks" | "odometer_km" | "note" | "step">
>;
type RecoveryPatch = Partial<Pick<RecoveryDraft, "odometer" | "note">> &
  Pick<RecoveryDraft, "shiftId">;
/** Uncommitted inputs survive failed writes and unrelated sync refreshes; only the matching save clears them. */
export class DraftBuffer {
  #pending: DraftPatch | null = null;
  #recoveryPending: RecoveryPatch | null = null;
  #revision = 0;
  #completedRecovery: { readonly shiftId: string } | null = null;
  get revision(): number {
    return this.#revision;
  }
  edit(patch: DraftPatch): void {
    this.#revision += 1;
    this.#pending = { ...this.#pending, ...patch };
  }
  editRecovery(patch: RecoveryPatch): void {
    this.#revision += 1;
    const previous =
      this.#recoveryPending?.shiftId === patch.shiftId ? this.#recoveryPending : null;
    this.#recoveryPending = { ...previous, ...patch };
  }
  /** Only a successful close can resolve edits still targeting that finished recovery. */
  completeRecovery(shiftId: string): void {
    this.#completedRecovery = { shiftId };
    if (this.#recoveryPending?.shiftId !== shiftId) return;
    this.#recoveryPending = null;
    this.#revision += 1;
  }
  merge(snapshot: ShiftSnapshot): ShiftSnapshot {
    if (snapshot.draft === null || snapshot.opening !== null) return snapshot;
    const saved = recoveryInput(snapshot);
    if (snapshot.recoveryParked)
      return { ...snapshot, draft: { ...snapshot.draft, ...this.#pending } };
    return {
      ...snapshot,
      draft: { ...snapshot.draft, ...this.#pending },
      recoveryInput: {
        ...saved,
        ...(this.#recoveryPending?.shiftId === snapshot.recoveryShift?.shift_id
          ? this.#recoveryPending
          : {}),
      },
    };
  }
  async persist(service: ShiftOpenService): Promise<void> {
    if (this.#pending === null && this.#recoveryPending === null) return;
    const token = this.#revision;
    const patch = this.#pending,
      recovery = this.#recoveryPending;
    try {
      if (patch !== null) await service.update(patch);
      if (recovery !== null) await this.#persistRecovery(service, recovery);
    } catch (error) {
      throw new OutboxWriteError(error);
    }
    if (token === this.#revision) {
      this.#pending = null;
      this.#recoveryPending = null;
      this.#revision += 1;
    }
  }
  async #persistRecovery(service: ShiftOpenService, recovery: RecoveryPatch): Promise<void> {
    const completed = this.#completedRecovery;
    try {
      await service.updateRecovery(recovery);
    } catch (error) {
      if (
        completed === this.#completedRecovery ||
        this.#completedRecovery?.shiftId !== recovery.shiftId
      )
        throw error;
    }
  }
}
