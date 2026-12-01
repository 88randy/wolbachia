import type { MessageKey } from "@wolbachia/i18n";

const REASONS: Readonly<Record<string, MessageKey>> = {
  zero_denominator: "figures.reason.zeroDenominator",
  source_permission_denied: "figures.reason.sourcePermissionDenied",
  quadrant_not_applicable: "figures.reason.quadrantNotApplicable",
  missing_source_endpoint: "figures.reason.missingSource",
  historical_snapshot_unavailable: "figures.reason.noSnapshot",
};

/** The API sends a reason code, never text; an unknown code still says the value is unavailable. */
export const figureReasonKey = (reason: string): MessageKey =>
  REASONS[reason] ?? "figures.reason.unknown";
