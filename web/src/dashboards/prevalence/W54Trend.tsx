import { useTranslation } from "react-i18next";
import { ChartSection } from "@/components/kit/ChartSection";
import { ChartPlot } from "../ChartPlot";
import type { Granularity } from "../dashboard-filters";
import type { PrevalenceDashboard } from "./prevalence-query";
import { useW54Chart } from "./use-w54-chart";
import { useW54Table } from "./use-w54-table";

interface W54TrendProps {
  dashboard: PrevalenceDashboard;
  granularity: Granularity;
}

export function W54Trend({ dashboard, granularity }: W54TrendProps) {
  const { t } = useTranslation();
  const chart = useW54Chart(dashboard, granularity);
  const table = useW54Table(dashboard.series, granularity);
  const title = t("analytics.w54.trendTitle");
  const config = { s0: { label: t("analytics.w54.value"), color: "var(--web-chart-1)" } };
  return (
    <ChartSection
      title={title}
      description={t("analytics.w54.chartHint")}
      chart={
        <ChartPlot
          kind="line"
          unit="percent"
          data={chart}
          config={config}
          granularity={granularity}
          bandKey="b0"
          categoryColumn={null}
          ariaLabel={title}
          connectNulls={false}
          referenceValue={dashboard.metric.internal_target.value}
          referenceLabel={t("analytics.w54.targetLine")}
        />
      }
      table={{ ...table, title: t("analytics.w54.tableCaption"), defaultOpen: true }}
    />
  );
}
