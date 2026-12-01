import type { MessageKey } from "@wolbachia/i18n";

/** The API sends a reason code, never text; an unknown code still says the value is unavailable. */
export const w54ReasonKey = (reason: string): MessageKey =>
  reason === "zero_denominator"
    ? "analytics.w54.zeroDenominator"
    : "analytics.w54.reasonUnavailable";
