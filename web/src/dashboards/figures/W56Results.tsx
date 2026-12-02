/* eslint-disable max-lines-per-function -- presentational JSX of a dashboard; splitting it into one-use fragments would hurt readability. */
import { useTranslation } from "react-i18next";
import { ChartSection } from "@/components/kit/ChartSection";
import { DashboardLoadState } from "@/components/kit/DashboardLoadState";
import { useFormatCalendarRange } from "../../format/use-formatters";
import { EmptyState } from "../../ui/EmptyState";
import { ErrorState } from "../../ui/ErrorState";
import { Refreshing } from "../../ui/Refreshing";
import { W53BlockPager } from "../W53BlockPager";
import { ComparisonChart } from "../comparison/ComparisonChart";
import type { FigureComparison } from "./figure-query";
import { METRIC_LABELS } from "./figure-metrics";
import type { useW56Page } from "./use-w56-page";
import { useFigureFormat } from "./use-figure-format";
import { useW56Table } from "./use-w56-table";

type Page = ReturnType<typeof useW56Page>;

function W56Chart({
  comparison,
  page,
  go,
}: { comparison: FigureComparison } & Pick<Page, "page" | "go">) {
  const { t } = useTranslation();
  const range = useFormatCalendarRange();
  const format = useFigureFormat();
  const table = useW56Table(comparison);
  const unit = comparison.results[0]?.figure.unit ?? "count";
  const title = t(
    comparison.group_by === "quadrant"
      ? "comparison.chart.titleQuadrant"
      : "comparison.chart.titleCenter",
    { indicator: t(METRIC_LABELS[comparison.metric]) },
  );
  const bars = comparison.results.map((row) => ({ ...row, value: row.figure.value }));
  const chart = bars.some((bar) => bar.value !== null) && (
    <ComparisonChart
      rows={bars.filter((bar) => bar.value !== null)}
      unit={unit}
      ariaLabel={t("comparison.chart.aria", { title })}
      formatLabel={(value) => format.value({ value, unit })}
    />
  );
  return (
    <ChartSection
      title={title}
      description={`${t("figures.w56.previousWindow")} ${range(comparison.previous_filters.date_from, comparison.previous_filters.date_to)}`}
      chart={chart}
      table={{ ...table, defaultOpen: true }}
    >
      <W53BlockPager
        blocks={comparison}
        page={page}
        onPage={(next) => {
          go({ page: next === 1 ? undefined : String(next) });
        }}
      />
    </ChartSection>
  );
}

export function W56Results({ query, page, go }: Pick<Page, "query" | "page" | "go">) {
  const { t } = useTranslation();
  const retry = () => {
    void query.refetch();
  };
  const comparison = query.data;
  if (!comparison) return <DashboardLoadState isError={query.isError} retry={retry} figures={0} />;
  return (
    <>
      {query.isFetching && <Refreshing />}
      {query.isError && <ErrorState message={t("analytics.state.loadError")} onRetry={retry} />}
      {comparison.results.length === 0 ? (
        <EmptyState kind="noData" message={t("comparison.empty")} />
      ) : (
        <W56Chart comparison={comparison} page={page} go={go} />
      )}
    </>
  );
}
