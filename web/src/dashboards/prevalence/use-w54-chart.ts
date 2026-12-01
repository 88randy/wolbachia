import { useTranslation } from "react-i18next";
import type { Granularity } from "../dashboard-filters";
import type { PrevalenceDashboard } from "./prevalence-query";
import { useW54Format } from "./use-w54-format";
import { prevalenceChart } from "./w54-chart";

/** Chart rows with API week labels formatted for the axis and the partial marker translated. */
export function useW54Chart(dashboard: PrevalenceDashboard, granularity: Granularity) {
  const { t } = useTranslation();
  const format = useW54Format();
  const partial = t(
    granularity === "week" ? "analytics.w54.partialWeek" : "analytics.w54.partialPeriod",
  );
  return prevalenceChart(dashboard.series, {
    partial,
    period: (point) => format.epiWeek(point, false),
  });
}
