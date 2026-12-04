import { useTranslation } from "react-i18next";
import type { W53TrendWeek } from "./w53-query";
import { W53TableNote } from "./W53TableNote";

/** The week of a trend row, with its partial or no-readings note as a muted second line. */
export function W53TrendWeekCell({ week }: { week: W53TrendWeek }) {
  const { t } = useTranslation();
  return (
    <>
      {week.week}
      {week.partial_week && <W53TableNote>{t("analytics.w53.trendPartialNote")}</W53TableNote>}
      {week.readings === 0 && <W53TableNote>{t("analytics.w53.trendNoReadings")}</W53TableNote>}
    </>
  );
}
