import { useTranslation } from "react-i18next";
import { TableBody } from "@/components/ui/table";
import { ScrollRegion } from "../../ui/ScrollRegion";
import type { Granularity } from "../dashboard-filters";
import type { PrevalencePeriod } from "./prevalence-query";
import { W54PeriodRow } from "./W54PeriodRow";
import { W54TableHead } from "./W54TableHead";

export function W54Table({
  series,
  granularity,
}: {
  series: readonly PrevalencePeriod[];
  granularity: Granularity;
}) {
  const { t } = useTranslation();
  const title = t("analytics.w54.tableCaption");
  return (
    <ScrollRegion label={title} className="max-h-96 overflow-auto rounded-xl border border-line">
      <table aria-label={title} className="w-full border-separate border-spacing-0 text-sm">
        <W54TableHead />
        <TableBody>
          {series.map((period) => (
            <W54PeriodRow key={period.period} period={period} granularity={granularity} />
          ))}
        </TableBody>
      </table>
    </ScrollRegion>
  );
}
