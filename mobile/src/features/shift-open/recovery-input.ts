import type { ShiftSnapshot } from "./service.ts";
import type { RecoveryDraft } from "./domain.ts";

export function recoveryInput(state: ShiftSnapshot): Pick<RecoveryDraft, "odometer" | "note"> {
  if (state.recoveryInput) return state.recoveryInput;
  const saved = state.draft?.recovery;
  return saved?.shiftId === state.recoveryShift?.shift_id && saved !== undefined
    ? saved
    : { odometer: "", note: "" };
}
