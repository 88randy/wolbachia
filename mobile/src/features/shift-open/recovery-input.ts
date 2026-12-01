import type { ShiftSnapshot } from "./service.ts";
import type { RecoveryDraft } from "./domain.ts";

export function recoveryInput(state: ShiftSnapshot): Pick<RecoveryDraft, "odometer" | "note"> {
  if (state.recoveryParked) return state.recoveryParked;
  if (state.recoveryInput) return state.recoveryInput;
  const saved = state.draft?.recovery;
  return saved?.shiftId === state.recoveryShift?.shift_id && saved !== undefined
    ? saved
    : { odometer: "", note: "" };
}
export function hasRecoveryOdometerWarning(state: ShiftSnapshot): boolean {
  const odometer = recoveryInput(state).odometer;
  return Boolean(
    state.recoveryShift &&
    /^\d+$/.test(odometer) &&
    Number(odometer) < state.recoveryShift.current_start_km,
  );
}
