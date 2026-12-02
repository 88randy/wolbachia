import { useTranslation } from "react-i18next";
import { useCan } from "../session/use-can";
import { InlineNotice } from "../ui/InlineNotice";
import { W53ThresholdNotice } from "./W53ThresholdNotice";
import { W53BandLegend } from "./W53BandLegend";
import type { W53Dashboard } from "./w53-query";
import { useW53Week } from "./use-w53-week";

/** Partial week, null average and missing record permissions: one notice, one line each. */
export function W53WeekNotes({ dashboard }: { dashboard: W53Dashboard }) {
  const { t } = useTranslation();
  const can = useCan();
  const { closingDate } = useW53Week(dashboard.week);
  const bands = dashboard.bands.filter((version) => version.bounds.length > 0);
  const notes = [
    dashboard.partial_week && t("analytics.w53.partialWeek", { date: closingDate }),
    dashboard.totals.eggs_per_counted.reason === "zero_denominator" &&
      t("analytics.w53.zeroDenominator"),
    (!can("egg_count.read") || !can("reading.read") || !can("quadrant.read")) &&
      t("analytics.w53.permissionHint"),
  ].filter((note) => note !== false);
  return (
    <div className="flex flex-col gap-3">
      {notes.length > 0 && (
        <InlineNotice>
          {notes.map((note) => (
            <p key={note}>{note}</p>
          ))}
        </InlineNotice>
      )}
      {bands.length === 0 ? <W53ThresholdNotice /> : <W53BandLegend bands={bands} />}
    </div>
  );
}
