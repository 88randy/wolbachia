import { useTranslation } from "react-i18next";
import type { ChartTableColumn } from "@/components/kit/ChartDataTable";
import type { ChartSectionTable } from "@/components/kit/ChartSection";
import { useFormatCalendarDate, useFormatNumber } from "../../format/use-formatters";
import { LarvalMetricValue } from "../../lab/larval/LarvalMetricValue";
import { LARVAL_METRICS, METRIC_LABELS } from "../../lab/larval/larval-query";
import type { LarvalPeriod } from "./larval-dashboard-query";

function metricCells(period: LarvalPeriod) {
  return Object.fromEntries(
    LARVAL_METRICS.map((metric) => {
      const { value, unit, reason } = period.figures[metric];
      return [metric, <LarvalMetricValue key={metric} {...{ value, unit, reason }} />];
    }),
  );
}

function useSeriesColumns(): ChartTableColumn[] {
  const { t } = useTranslation();
  return [
    { key: "period", label: t("larval.dashboard.period") },
    { key: "epiWeek", label: t("larval.dashboard.epiWeek") },
    { key: "surveys", label: t("larval.dashboard.surveys"), numeric: true },
    ...LARVAL_METRICS.map((metric) => ({
      key: metric,
      label: t(METRIC_LABELS[metric]),
      numeric: true,
    })),
  ];
}

/** The series as a table: one row per period, the surveys behind it and each index. */
export function useLarvalSeriesTable(series: readonly LarvalPeriod[]): ChartSectionTable {
  const formatDate = useFormatCalendarDate();
  const formatNumber = useFormatNumber();
  return {
    defaultOpen: true,
    columns: useSeriesColumns(),
    rows: series.map((period) => ({
      key: period.period,
      cells: {
        period: formatDate(period.period),
        epiWeek: period.epi_week ?? "",
        surveys: formatNumber(period.surveys),
        ...metricCells(period),
      },
    })),
  };
}
