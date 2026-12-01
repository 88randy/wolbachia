import { useLanguage } from "../i18n/use-language";
import type { W53Metric } from "./w53-query";

/** A missing denominator is unavailable, never a measured zero. */
export function W53MetricValue({ metric }: { metric: W53Metric }) {
  const { language } = useLanguage();
  return metric.value === null
    ? "—"
    : new Intl.NumberFormat(language, { maximumFractionDigits: 2 }).format(metric.value);
}
