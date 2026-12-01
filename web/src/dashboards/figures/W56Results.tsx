/* eslint-disable max-lines-per-function -- presentational JSX of a screen; splitting it into one-use fragments would hurt readability. */
import { useTranslation } from "react-i18next";
import { useFormatCalendarRange } from "../../format/use-formatters";
import { Card } from "../../ui/Card";
import { EmptyState } from "../../ui/EmptyState";
import { ErrorState } from "../../ui/ErrorState";
import { Refreshing } from "../../ui/Refreshing";
import { W53BlockPager } from "../W53BlockPager";
import { W53LoadState } from "../W53LoadState";
import { ComparisonChart } from "../comparison/ComparisonChart";
import { METRIC_LABELS } from "./figure-metrics";
import type { useW56Page } from "./use-w56-page";
import { useFigureFormat } from "./use-figure-format";
import { W56Table } from "./W56Table";

type Page = ReturnType<typeof useW56Page>;

export function W56Results({ query, page, go }: Pick<Page, "query" | "page" | "go">) {
  const { t } = useTranslation();
  const range = useFormatCalendarRange();
  const format = useFigureFormat();
  const retry = () => {
    void query.refetch();
  };
  const comparison = query.data;
  if (!comparison) return <W53LoadState isError={query.isError} retry={retry} />;
  const unit = comparison.results[0]?.figure.unit ?? "count";
  const title = t(
    comparison.group_by === "quadrant"
      ? "comparison.chart.titleQuadrant"
      : "comparison.chart.titleCenter",
    { indicator: t(METRIC_LABELS[comparison.metric]) },
  );
  const bars = comparison.results.map((row) => ({
    center_id: row.center_id,
    center_name: row.center_name,
    quadrant_code: row.quadrant_code,
    value: row.figure.value,
  }));
  return (
    <>
      {query.isFetching && <Refreshing />}
      {query.isError && <ErrorState message={t("analytics.state.loadError")} onRetry={retry} />}
      {comparison.results.length === 0 ? (
        <EmptyState kind="noData" message={t("comparison.empty")} />
      ) : (
        <Card title={title}>
          <div className="flex flex-col gap-4">
            {bars.some((bar) => bar.value !== null) && (
              <ComparisonChart
                rows={bars.filter((bar) => bar.value !== null)}
                unit={unit}
                ariaLabel={t("comparison.chart.aria", { title })}
                formatLabel={(value) => format.value({ value, unit })}
              />
            )}
            <W56Table comparison={comparison} caption={title} />
            <W53BlockPager
              blocks={comparison}
              page={page}
              onPage={(next) => {
                go({ page: next === 1 ? undefined : String(next) });
              }}
            />
            <p className="m-0 text-xs text-ink-2">
              {t("figures.w56.previousWindow")}{" "}
              {range(comparison.previous_filters.date_from, comparison.previous_filters.date_to)}
            </p>
          </div>
        </Card>
      )}
    </>
  );
}
