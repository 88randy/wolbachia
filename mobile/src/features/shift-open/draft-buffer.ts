import { OutboxWriteError } from "../../outbox/outbox-repository.ts";
import type { OpenShiftDraft, RecoveryDraft } from "./domain.ts";
import type { ShiftOpenService, ShiftSnapshot } from "./service.ts";
import { recoveryInput } from "./recovery-input.ts";
export type DraftPatch = Partial<
  Pick<OpenShiftDraft, "motorcycle_code" | "checks" | "odometer_km" | "note" | "step">
>;
/** Uncommitted inputs survive failed writes and unrelated sync refreshes; only the matching save clears them. */
export class DraftBuffer {
  #pending: DraftPatch | null = null;
  #recoveryPending:
    (Partial<Pick<RecoveryDraft, "odometer" | "note">> & Pick<RecoveryDraft, "shiftId">) | null =
    null;
  #revision = 0;
  get revision(): number {
    return this.#revision;
  }
  edit(patch: DraftPatch): void {
    this.#revision += 1;
    this.#pending = { ...this.#pending, ...patch };
  }
  editRecovery(
    patch: Partial<Pick<RecoveryDraft, "odometer" | "note">> & Pick<RecoveryDraft, "shiftId">,
  ): void {
    this.#revision += 1;
    const previous =
      this.#recoveryPending?.shiftId === patch.shiftId ? this.#recoveryPending : null;
    this.#recoveryPending = { ...previous, ...patch };
  }
  merge(snapshot: ShiftSnapshot): ShiftSnapshot {
    if (snapshot.draft === null || snapshot.opening !== null) return snapshot;
    const saved = recoveryInput(snapshot);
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
      if (recovery !== null) await service.updateRecovery(recovery);
    } catch (error) {
      throw new OutboxWriteError(error);
    }
    if (token === this.#revision) {
      this.#pending = null;
      this.#recoveryPending = null;
      this.#revision += 1;
    }
  }
}
