import { useId } from "react";
import { CartesianGrid, Legend, Line, LineChart, Tooltip, XAxis, YAxis } from "recharts";
import { useTranslation } from "react-i18next";
import { ChartDataTable } from "@/components/kit/ChartDataTable";
import { ChartContainer } from "@/components/ui/chart";
import { seriesColor, seriesDash } from "../dashboards/series-style";
import { useLanguage } from "../i18n/use-language";
import type { ChartProps } from "./chart-types";
import { useTrendTable } from "./use-trend-table";

const MARGIN = { top: 8, right: 12, bottom: 0, left: 0 };

function TrendLines({ labels, series, valueSuffix = "", title }: ChartProps) {
  const { language } = useLanguage();
  const format = (value: number) => `${value.toLocaleString(language)}${valueSuffix}`;
  const rows = labels.map((label, index) => ({
    label,
    ...Object.fromEntries(series.map((item) => [item.id, item.values[index]])),
  }));
  return (
    <ChartContainer config={{}} height={240} role="img" aria-label={title}>
      <LineChart data={rows} margin={MARGIN}>
        <CartesianGrid vertical={false} stroke="var(--web-chart-grid)" />
        <XAxis dataKey="label" tickLine={false} tickMargin={8} minTickGap={16} />
        <YAxis width={48} tickLine={false} axisLine={false} tickFormatter={format} />
        <Tooltip formatter={(value) => (typeof value === "number" ? format(value) : value)} />
        <Legend iconType="plainline" />
        {series.map((item, index) => (
          <Line
            key={item.id}
            dataKey={item.id}
            name={item.label}
            stroke={seriesColor((item.tone ?? index + 1) - 1)}
            strokeDasharray={seriesDash(index)}
            strokeWidth={2}
            isAnimationActive={false}
          />
        ))}
      </LineChart>
    </ChartContainer>
  );
}

/** Thin series (color + dash) with a legend, a tooltip and the same values in a table. */
export function TrendChart(props: ChartProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const table = useTrendTable(props);
  return (
    <figure aria-labelledby={titleId} className="m-0 flex min-w-0 flex-col gap-3">
      <figcaption id={titleId} className="text-label font-semibold text-ink">
        {props.title}
      </figcaption>
      {props.labels.length === 0 ? (
        <p className="m-0 text-label text-ink-2">{t("analytics.chart.noData")}</p>
      ) : (
        <TrendLines {...props} />
      )}
      <ChartDataTable title={props.title} {...table} />
    </figure>
  );
}
