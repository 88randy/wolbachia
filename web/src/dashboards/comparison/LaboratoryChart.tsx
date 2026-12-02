/* eslint-disable max-lines-per-function -- presentational JSX of a dashboard; splitting it into one-use fragments would hurt readability. */
import { useTranslation } from "react-i18next";
import { ChartSection } from "@/components/kit/ChartSection";
import { EmptyState } from "../../ui/EmptyState";
import { ComparisonChart } from "./ComparisonChart";
import type { Comparison, ComparisonRequest } from "./comparison-query";
import { useComparisonTable } from "./use-comparison-table";

/** The laboratory indicator as bars and its equivalent table, or the empty period. */
export function LaboratoryChart({
  comparison,
  request,
}: {
  comparison: Comparison;
  request: ComparisonRequest;
}) {
  const { t } = useTranslation();
  const table = useComparisonTable(comparison, request.indicator);
  const title = t(
    request.group === "quadrant"
      ? "comparison.chart.titleQuadrant"
      : "comparison.chart.titleCenter",
    { indicator: t(`comparison.indicator.${request.indicator}`) },
  );
  return (
    <ChartSection
      title={title}
      description={
        comparison.group_by === "quadrant" ? t("comparison.chart.legendCenter") : undefined
      }
      chart={
        comparison.rows.length > 0 && (
          <ComparisonChart
            rows={comparison.rows}
            unit={comparison.unit}
            ariaLabel={t("comparison.chart.aria", { title })}
          />
        )
      }
      table={{ ...table, title: t("comparison.title"), defaultOpen: true }}
    >
      {comparison.rows.length === 0 && (
        <EmptyState kind="noResults" message={t("comparison.empty")} />
      )}
    </ChartSection>
  );
}
