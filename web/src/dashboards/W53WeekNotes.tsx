import { useTranslation } from "react-i18next";
import { useCan } from "../session/use-can";
import { InlineNotice } from "../ui/InlineNotice";
import { W53ThresholdNotice } from "./W53ThresholdNotice";
import { W53BandLegend } from "./W53BandLegend";
import type { W53Dashboard } from "./w53-query";
import { useW53Week } from "./use-w53-week";

export function W53WeekNotes({ dashboard }: { dashboard: W53Dashboard }) {
  const { t } = useTranslation();
  const can = useCan();
  const { closingDate } = useW53Week(dashboard.week);
  const bands = dashboard.bands.filter((version) => version.bounds.length > 0);
  return (
    <div className="flex flex-col gap-3">
      {dashboard.partial_week && (
        <InlineNotice>
          <p>{t("analytics.w53.partialWeek", { date: closingDate })}</p>
        </InlineNotice>
      )}
      {bands.length === 0 ? <W53ThresholdNotice /> : <W53BandLegend bands={bands} />}
      {dashboard.totals.eggs_per_counted.reason === "zero_denominator" && (
        <InlineNotice>
          <p>{t("analytics.w53.zeroDenominator")}</p>
        </InlineNotice>
      )}
      {(!can("egg_count.read") || !can("reading.read") || !can("quadrant.read")) && (
        <InlineNotice>
          <p>{t("analytics.w53.permissionHint")}</p>
        </InlineNotice>
      )}
    </div>
  );
}
