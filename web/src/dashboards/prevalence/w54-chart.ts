import type { ChartData, ChartRow } from "../chart-data";
import type { PrevalencePeriod } from "./prevalence-query";

/** The plot and table share server values, null buckets and exact API epi week labels. */
export function prevalenceChart(
  series: readonly PrevalencePeriod[],
  partialLabel: string,
): ChartData {
  const rows = series.map(({ period, epi_week, metric }): ChartRow => ({
    x: `${epi_week ?? period}${metric.partial ? ` · ${partialLabel}` : ""}`,
    s0: metric.value,
    s0n: metric.n,
    b0:
      metric.confidence_interval.lower === null || metric.confidence_interval.upper === null
        ? null
        : [metric.confidence_interval.lower, metric.confidence_interval.upper],
  }));
  return {
    rows,
    series: [
      {
        dataKey: "s0",
        bandKey: "b0",
        source: {
          key: "prevalence",
          label: { code: "analytics.w54.value", params: {} },
          points: [],
        },
      },
    ],
  };
}
