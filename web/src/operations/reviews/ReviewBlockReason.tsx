import { useTranslation } from "react-i18next";
import { useFormatDateTime } from "../../format/use-format-date-time";
import { nameOrDash } from "../../lookups/use-reference-names";
import { finalDecision } from "./review-block-reason";
import { reviewStateKey } from "./review-labels";
import type { ReviewRecordState } from "./use-review-record";

/** Visible reason for disabled decisions; the buttons point at it with aria-describedby. */
export function ReviewBlockReason({ state, id }: { state: ReviewRecordState; id: string }) {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  const key = state.blockKey;
  if (!key) return null;
  const decision = state.review ? finalDecision(state.review) : undefined;
  const author = decision?.created_by ? nameOrDash(decision.created_by_name) : null;
  const finalKey =
    key === "reviews.block.final" && !(decision && author) ? "reviews.block.finalNoAuthor" : key;
  const text = t(finalKey, {
    min: state.limits.minLength,
    state: state.review ? t(reviewStateKey(state.review.decision_state.kind)) : "",
    author,
    date: decision ? format(decision.created_at) : "",
  });
  return (
    <p id={id} className="text-sm">
      {text}
    </p>
  );
}
