import type { MessageKey } from "@wolbachia/i18n";
import type { Review } from "./review-query";

export interface BlockInput {
  review: Review | undefined;
  isFresh: boolean;
  isOnline: boolean;
  isBusy: boolean;
  needsReview: boolean;
  isReasonValid: boolean;
}

/** Why every decision is disabled, in the order a person can act on it; null when none is. */
export function reviewBlockKey(input: BlockInput): MessageKey | null {
  if (input.review?.decision_state.terminal !== false) {
    return input.review ? "reviews.block.final" : "reviews.block.loading";
  }
  if (!input.isFresh) return "reviews.block.loading";
  if (!input.isOnline) return "reviews.block.offline";
  if (input.isBusy) return "reviews.block.busy";
  if (input.needsReview) return "reviews.block.refresh";
  if (!input.isReasonValid) return "reviews.block.reasonShort";
  return null;
}

/** The decision that made the review final, when the timeline carries it. */
export function finalDecision(review: Review): Review["timeline"][number] | undefined {
  return review.timeline.filter((decision) => decision.is_terminal).at(-1);
}
