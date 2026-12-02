import { useTranslation } from "react-i18next";
import { ChartSection } from "@/components/kit/ChartSection";
import { useFormatCalendarRange } from "../../format/use-formatters";
import { W53BlockPager } from "../W53BlockPager";
import { ComparisonChart } from "../comparison/ComparisonChart";
import type { FigureComparison } from "./figure-query";
import { METRIC_LABELS } from "./figure-metrics";
import type { useW56Page } from "./use-w56-page";
import { useFigureFormat } from "./use-figure-format";
import { useW56Table } from "./use-w56-table";

type Props = { comparison: FigureComparison } & Pick<ReturnType<typeof useW56Page>, "page" | "go">;

/** Bars for the rows that have a value; the others are only in the table. */
function W56Bars({ comparison, title }: { comparison: FigureComparison; title: string }) {
  const { t } = useTranslation();
  const format = useFigureFormat();
  const unit = comparison.results[0]?.figure.unit ?? "count";
  const bars = comparison.results.flatMap((row) =>
    row.figure.value === null ? [] : [{ ...row, value: row.figure.value }],
  );
  if (bars.length === 0) return null;
  return (
    <ComparisonChart
      rows={bars}
      unit={unit}
      ariaLabel={t("comparison.chart.aria", { title })}
      formatLabel={(value) => format.value({ value, unit })}
    />
  );
}

/** One metric as bars and the same server rows as a table, with its pager. */
export function W56Chart({ comparison, page, go }: Props) {
  const { t } = useTranslation();
  const range = useFormatCalendarRange();
  const table = useW56Table(comparison);
  const group = comparison.group_by === "quadrant" ? "titleQuadrant" : "titleCenter";
  const title = t(`comparison.chart.${group}`, { indicator: t(METRIC_LABELS[comparison.metric]) });
  const { date_from: from, date_to: to } = comparison.previous_filters;
  const onPage = (next: number) => {
    go({ page: next === 1 ? undefined : String(next) });
  };
  return (
    <ChartSection
      title={title}
      description={`${t("figures.w56.previousWindow")} ${range(from, to)}`}
      chart={<W56Bars comparison={comparison} title={title} />}
      table={{ ...table, defaultOpen: true }}
    >
      <W53BlockPager blocks={comparison} page={page} onPage={onPage} />
    </ChartSection>
  );
}
