import type { Schemas } from "@wolbachia/api-client";
import type { MessageKey } from "@wolbachia/i18n";

/** API codes to static message keys; never built by concatenation. */
export const PUBLIC_STATUS_LABELS = {
  pending_review: "publicCounting.status.pendingReview",
  accepted: "publicCounting.status.accepted",
  rejected: "publicCounting.status.rejected",
} as const satisfies Record<Schemas["PublicSubmissionStatusEnum"], MessageKey>;

export const PUBLIC_REASON_LABELS = {
  valid_annotation: "publicCounting.reason.validAnnotation",
  not_egg_paddle: "publicCounting.reason.notEggPaddle",
  poor_quality: "publicCounting.reason.poorQuality",
  wrong_marks: "publicCounting.reason.wrongMarks",
  personal_data: "publicCounting.reason.personalData",
  duplicate: "publicCounting.reason.duplicate",
  other: "publicCounting.reason.other",
} as const satisfies Record<Schemas["PublicDecisionReasonEnum"], MessageKey>;
