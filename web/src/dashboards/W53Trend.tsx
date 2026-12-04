import { useTranslation } from "react-i18next";
import { ChartSection } from "@/components/kit/ChartSection";
import { ChartPlot } from "./ChartPlot";
import type { W53TrendWeek } from "./w53-query";
import { useW53Trend } from "./use-w53-trend";

/** Eggs per counted paddle over the weeks ending at the selected one; gaps stay gaps. */
export function W53Trend({ trend }: { trend: readonly W53TrendWeek[] }) {
  const { t } = useTranslation();
  const { chart, table } = useW53Trend(trend);
  const title = t("analytics.w53.trendTitle", { weeks: trend.length });
  const hasValue = chart.rows.some((row) => typeof row["s0"] === "number");
  return (
    <ChartSection
      id="entomology-trend"
      title={title}
      description={t("analytics.w53.trendHint")}
      chart={
        hasValue && (
          <ChartPlot
            kind="line"
            unit="number"
            data={chart}
            config={{ s0: { label: t("analytics.w53.average"), color: "var(--web-chart-1)" } }}
            granularity="week"
            bandKey={null}
            categoryColumn={null}
            ariaLabel={title}
            connectNulls={false}
          />
        )
      }
      table={{ ...table, title: t("analytics.w53.trendTable") }}
    />
  );
}
