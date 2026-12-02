/* eslint-disable max-lines-per-function -- presentational JSX of a dashboard; splitting it into one-use fragments would hurt readability. */
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import { useTranslation } from "react-i18next";
import { ChartContainer } from "@/components/ui/chart";
import type { WeekRow } from "./portal-data";
import { usePortalFormat } from "./use-portal-format";

const CHART_HEIGHT = 300;
const Y_WIDTH = 48;
const RADIUS: [number, number, number, number] = [4, 4, 0, 0];

function TipBody({
  weeks,
  label,
  value,
}: {
  weeks: readonly WeekRow[];
  label: string;
  value: unknown;
}) {
  const { t } = useTranslation();
  const format = usePortalFormat();
  const suppressed = weeks.find((week) => week.weekStart === label)?.suppressed;
  const text = suppressed
    ? t("portal.state.suppressed")
    : typeof value === "number"
      ? format.number(value)
      : t("portal.card.noData");
  return (
    <div className="grid gap-1 rounded-xl border border-line bg-surface px-3 py-2 text-caption text-ink shadow-overlay">
      <p className="m-0 font-semibold">{`${t("portal.trends.week")} ${format.date(label)}`}</p>
      <p className="m-0 tabular-nums">{`${t("portal.trends.releases")}: ${text}`}</p>
    </div>
  );
}

/** W70 releases per week (aggregates only; protected weeks carry no bar). */
export function PortalTrendsChart({ weeks }: { weeks: readonly WeekRow[] }) {
  const { t } = useTranslation();
  const format = usePortalFormat();
  return (
    <ChartContainer
      config={{ releases: { label: t("portal.trends.releases"), color: "var(--web-chart-1)" } }}
      height={CHART_HEIGHT}
      role="img"
      aria-label={t("portal.trends.chartLabel")}
    >
      <BarChart data={weeks.map((week) => ({ ...week }))} margin={{ top: 8, right: 8, left: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--web-chart-grid)" />
        <XAxis
          dataKey="weekStart"
          tickLine={false}
          tickMargin={8}
          minTickGap={16}
          tickFormatter={(value: string) => format.date(value)}
        />
        <YAxis
          width={Y_WIDTH}
          tickLine={false}
          axisLine={false}
          allowDecimals={false}
          tickFormatter={(value: number) => format.number(value)}
        />
        <Tooltip
          cursor={{ fill: "var(--color-tint)" }}
          content={(tip) =>
            tip.active && typeof tip.label === "string" ? (
              <TipBody weeks={weeks} label={tip.label} value={tip.payload[0]?.value} />
            ) : null
          }
        />
        <Bar dataKey="releases" fill="var(--color-releases)" radius={RADIUS} maxBarSize={44} />
      </BarChart>
    </ChartContainer>
  );
}
