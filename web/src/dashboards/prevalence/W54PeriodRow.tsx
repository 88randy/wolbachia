import { useTranslation } from "react-i18next";
import { TableRow } from "@/components/ui/table";
import type { Granularity } from "../dashboard-filters";
import type { PrevalencePeriod } from "./prevalence-query";
import { W54MetricCells } from "./W54MetricCells";

export function W54PeriodRow({
  period,
  granularity,
}: {
  period: PrevalencePeriod;
  granularity: Granularity;
}) {
  const { t } = useTranslation();
  return (
    <TableRow>
      <th
        scope="row"
        className="sticky left-0 bg-surface p-2 text-left font-mono font-medium whitespace-nowrap"
      >
        {period.epi_week ?? period.period}
        {period.metric.partial && (
          <span className="mt-1 block text-xs text-ink-2">
            {t(
              granularity === "week" ? "analytics.w54.partialWeek" : "analytics.w54.partialPeriod",
            )}
          </span>
        )}
      </th>
      <W54MetricCells metric={period.metric} />
    </TableRow>
  );
}
