import { useTranslation } from "react-i18next";
import { useFormatCalendarDate } from "../../format/use-formatters";
import type { Review } from "./review-query";
import { earlyCaptureFacts } from "./early-capture-facts";
import styles from "./reviews.module.css";

/** Why a capture came before its task's due date (#391); nothing for any other review code. */
export function ReviewEarlyCapture({ review }: { review: Review }) {
  const { t } = useTranslation();
  const formatDate = useFormatCalendarDate();
  const facts = earlyCaptureFacts(review.code, review.params, review.original_event.payload);
  if (!facts) return null;
  return (
    <section aria-labelledby="review-early-title">
      <h3 id="review-early-title">{t("reviews.early.title")}</h3>
      <dl className={styles.facts}>
        <dt>{t("reviews.early.dueDate")}</dt>
        <dd>{formatDate(facts.dueDate)}</dd>
        <dt>{t("reviews.early.reason")}</dt>
        <dd>{t(facts.reason)}</dd>
        {facts.note ? (
          <>
            <dt>{t("reviews.early.note")}</dt>
            <dd>{facts.note}</dd>
          </>
        ) : null}
      </dl>
    </section>
  );
}
