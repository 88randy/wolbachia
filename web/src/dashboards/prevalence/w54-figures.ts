import type { PrevalenceMetric } from "./prevalence-query";
import type { useW54Format } from "./use-w54-format";

export function prevalenceFigures(
  metric: PrevalenceMetric,
  format: ReturnType<typeof useW54Format>,
) {
  return [
    {
      key: "value",
      text: format.percent(metric.value),
      filters: metric.value === null ? null : metric.link_filters,
    },
    {
      key: "positive",
      text: format.number(metric.numerator),
      filters: metric.numerator_link_filters,
    },
    { key: "valid", text: format.number(metric.denominator), filters: metric.link_filters },
    { key: "n", text: format.number(metric.n), filters: metric.link_filters },
    {
      key: "interval",
      text: format.interval(metric),
      filters: metric.confidence_interval.lower === null ? null : metric.link_filters,
    },
  ] as const;
}
