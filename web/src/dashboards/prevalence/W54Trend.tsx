import { useTranslation } from "react-i18next";
import { Card } from "../../ui/Card";
import { ChartPlot } from "../ChartPlot";
import type { Granularity } from "../dashboard-filters";
import type { PrevalenceDashboard } from "./prevalence-query";
import { useW54Chart } from "./use-w54-chart";
import { W54Table } from "./W54Table";

interface W54TrendProps {
  dashboard: PrevalenceDashboard;
  granularity: Granularity;
}

export function W54Trend({ dashboard, granularity }: W54TrendProps) {
  const { t } = useTranslation();
  const chart = useW54Chart(dashboard, granularity);
  const title = t("analytics.w54.trendTitle");
  const config = { s0: { label: t("analytics.w54.value"), color: "var(--web-chart-1)" } };
  return (
    <Card title={title}>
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
      <p className="mb-3 text-xs text-ink-2">{t("analytics.w54.chartHint")}</p>
      <W54Table series={dashboard.series} granularity={granularity} />
    </Card>
  );
}
