import { captureShiftId } from "../ovitrap-check/shift-authorization.ts";
import type { ShiftSnapshot } from "./service.ts";

/** The open, not locally closed shift, or null. */
export function openShiftId(snapshot: ShiftSnapshot): string | null {
  return snapshot.opening && !snapshot.locallyClosedAt
    ? (snapshot.draft?.clientShiftId ?? null)
    : null;
}
/** Capture is open, or the only block is a severe replacement (the courier may change again). */
export function canChangeMotorcycle(snapshot: ShiftSnapshot | null): boolean {
  if (snapshot === null) return false;
  if (captureShiftId(snapshot) !== "") return true;
  return (
    openShiftId(snapshot) !== null &&
    snapshot.gate === "severe" &&
    snapshot.hasSevereChange === true
  );
}
