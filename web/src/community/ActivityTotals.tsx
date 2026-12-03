import type { Schemas } from "@wolbachia/api-client";
import { useTranslation } from "react-i18next";
import { useFormatNumber } from "../format/use-formatters";

/**
 * Active activities and attendance of every match (not only the visible page), as one quiet line
 * in the toolbar row.
 */
export function ActivityTotals({ totals }: { totals: Schemas["CommunityTotals"] | undefined }) {
  const { t } = useTranslation();
  const formatNumber = useFormatNumber();
  if (totals === undefined) return null;
  return (
    <p className="m-0 text-label whitespace-nowrap text-ink-2" aria-live="polite">
      {t("community.totals.activities")}{" "}
      <strong className="font-mono text-ink tabular-nums">
        {formatNumber(totals.active_activity_count)}
      </strong>
      {" · "}
      {t("community.totals.attendance")}{" "}
      <strong className="font-mono text-ink tabular-nums">
        {formatNumber(Number(totals.attendance))}
      </strong>
    </p>
  );
}
