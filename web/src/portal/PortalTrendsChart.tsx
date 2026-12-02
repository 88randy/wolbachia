import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import type { TooltipContentProps } from "recharts";
import type { NameType, ValueType } from "recharts/types/component/DefaultTooltipContent";
import { useTranslation } from "react-i18next";
import { ChartContainer } from "@/components/ui/chart";
import type { WeekRow } from "./portal-data";
import { usePortalFormat } from "./use-portal-format";

const MARGIN = { top: 8, right: 8, left: 0 };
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
  const numeric = typeof value === "number" ? format.number(value) : t("portal.card.noData");
  const text = suppressed ? t("portal.state.suppressed") : numeric;
  return (
    <div className="grid gap-1 rounded-xl border border-line bg-surface px-3 py-2 text-caption text-ink shadow-overlay">
      <p className="m-0 font-semibold">{`${t("portal.trends.week")} ${format.date(label)}`}</p>
      <p className="m-0 tabular-nums">{`${t("portal.trends.releases")}: ${text}`}</p>
    </div>
  );
}

const X_AXIS = { dataKey: "weekStart", tickLine: false, tickMargin: 8, minTickGap: 16 } as const;
const Y_AXIS = { width: 48, tickLine: false, axisLine: false, allowDecimals: false } as const;

/** W70 releases per week (aggregates only; protected weeks carry no bar). */
export function PortalTrendsChart({ weeks }: { weeks: readonly WeekRow[] }) {
  const { t } = useTranslation();
  const format = usePortalFormat();
  const config = { releases: { label: t("portal.trends.releases"), color: "var(--web-chart-1)" } };
  const tip = ({ active, label, payload }: TooltipContentProps<ValueType, NameType>) =>
    active && typeof label === "string" ? (
      <TipBody weeks={weeks} label={label} value={payload[0]?.value} />
    ) : null;
  return (
    <ChartContainer
      config={config}
      height={300}
      role="img"
      aria-label={t("portal.trends.chartLabel")}
    >
      <BarChart data={weeks.map((week) => ({ ...week }))} margin={MARGIN}>
        <CartesianGrid vertical={false} stroke="var(--web-chart-grid)" />
        <XAxis {...X_AXIS} tickFormatter={format.date} />
        <YAxis {...Y_AXIS} tickFormatter={format.number} />
        <Tooltip cursor={{ fill: "var(--color-tint)" }} content={tip} />
        <Bar dataKey="releases" fill="var(--color-releases)" radius={RADIUS} maxBarSize={44} />
      </BarChart>
    </ChartContainer>
  );
}
