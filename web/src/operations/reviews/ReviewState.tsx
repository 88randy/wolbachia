import { useTranslation } from "react-i18next";
import { StatusBadge } from "@/components/kit/StatusBadge";
import type { Review } from "./review-query";
export function ReviewState({ review }: { review: Review }) {
  const { t } = useTranslation();
  return (
    <>
      <dt>{t("reviews.workspace.ingest")}</dt>
      <dd>
        <StatusBadge domain="fieldEvent" state={review.kind} />
      </dd>
      <dt>{t("reviews.workspace.current")}</dt>
      <dd>
        <StatusBadge domain="reviewDecision" state={review.decision_state.kind} />
      </dd>
    </>
  );
}
