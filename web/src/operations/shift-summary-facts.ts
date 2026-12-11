import type { Locale } from "@wolbachia/i18n";
import type { ShiftDetail } from "./shift-validation";

/** The motorcycles of the shift in order ("M-01 → M-02"); the detail below has each segment. */
function motorcycleChain(shift: ShiftDetail): string {
  if (shift.motorcycle_uses.length < 2) return shift.motorcycle_code;
  return shift.motorcycle_uses.map((use) => use.motorcycle_code).join(" → ");
}

/** Format only the shift facts exposed by the current API, retaining unavailable values. */
export function buildShiftSummaryFacts(
  shift: ShiftDetail,
  text: { language: Locale; unavailable: string; courierName: string },
) {
  const { language, unavailable, courierName } = text;
  return [
    ["shift.field.courierShort", courierName],
    ["shift.field.motorcycle", motorcycleChain(shift)],
    ["shift.field.odometerOpen", shift.odometer_open_km.toLocaleString(language)],
    ["shift.field.odometerClose", shift.odometer_close_km?.toLocaleString(language) ?? unavailable],
  ] as const;
}
