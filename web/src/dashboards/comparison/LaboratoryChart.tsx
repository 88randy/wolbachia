import { useTranslation } from "react-i18next";
import { ChartSection } from "@/components/kit/ChartSection";
import { useFormatCalendarDate } from "../../format/use-formatters";
import { EmptyState } from "../../ui/EmptyState";
import { ComparisonChart } from "./ComparisonChart";
import type { Comparison, ComparisonRequest } from "./comparison-query";
import { useComparisonTable } from "./use-comparison-table";

type Props = { comparison: Comparison; request: ComparisonRequest };

/** The chart title and its one-line description (center legend and previous window). */
function useLaboratoryText({ comparison, request }: Props) {
  const { t } = useTranslation();
  const formatDay = useFormatCalendarDate();
  const group = request.group === "quadrant" ? "titleQuadrant" : "titleCenter";
  const indicator = t(`comparison.indicator.${request.indicator}`);
  const legend = comparison.group_by === "quadrant" ? `${t("comparison.chart.legendCenter")} ` : "";
  const from = formatDay(comparison.previous_from);
  const to = formatDay(comparison.previous_to);
  return {
    title: t(`comparison.chart.${group}`, { indicator }),
    description: `${legend}${t("comparison.note", { from, to })}`,
  };
}

/** The laboratory indicator as bars and its equivalent table, or the empty period. */
export function LaboratoryChart({ comparison, request }: Props) {
  const { t } = useTranslation();
  const table = useComparisonTable(comparison, request.indicator);
  const { title, description } = useLaboratoryText({ comparison, request });
  const isEmpty = comparison.rows.length === 0;
  const aria = t("comparison.chart.aria", { title });
  return (
    <ChartSection
      title={title}
      description={description}
      chart={
        !isEmpty && (
          <ComparisonChart rows={comparison.rows} unit={comparison.unit} ariaLabel={aria} />
        )
      }
      table={{ ...table, title: t("comparison.title"), defaultOpen: true }}
    >
      {isEmpty && <EmptyState kind="noResults" message={t("comparison.empty")} />}
    </ChartSection>
  );
}
