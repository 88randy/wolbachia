import type { ChartData, ChartRow } from "../chart-data";
import type { PrevalencePeriod } from "./prevalence-query";

/** The plot and table share server values, null buckets and exact API epi week labels. */
export function prevalenceChart(
  series: readonly PrevalencePeriod[],
  label: { partial: string; period: (period: PrevalencePeriod) => string },
): ChartData {
  const rows = series.map((point): ChartRow => ({
    x: `${label.period(point)}${point.metric.partial ? ` · ${label.partial}` : ""}`,
    s0: point.metric.value,
    s0n: point.metric.n,
    b0:
      point.metric.confidence_interval.lower === null ||
      point.metric.confidence_interval.upper === null
        ? null
        : [point.metric.confidence_interval.lower, point.metric.confidence_interval.upper],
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
