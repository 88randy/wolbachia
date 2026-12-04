import { useTranslation } from "react-i18next";
import { useFormatCalendarDate } from "../../format/use-formatters";
import { earlyCaptureFacts } from "./early-capture-facts";
import type { ReviewRow } from "./review-query";

/** "Scheduled: 5 Feb 2026 · Flooded" for a `capture_before_due` row (#391); null otherwise. */
export function useEarlyCaptureSummary(): (row: ReviewRow) => string | null {
  const { t } = useTranslation();
  const formatDate = useFormatCalendarDate();
  return (row) => {
    const facts = earlyCaptureFacts(row.code, row.params);
    return (
      facts &&
      t("reviews.early.summary", { date: formatDate(facts.dueDate), reason: t(facts.reason) })
    );
  };
}
