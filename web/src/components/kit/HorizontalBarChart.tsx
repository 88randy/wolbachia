import { Bar, BarChart, CartesianGrid, LabelList, XAxis, YAxis } from "recharts";
import { ChartContainer } from "@/components/ui/chart";

export interface HorizontalBar {
  name: string;
  value: number;
  /** A chart token (`var(--web-chart-n)`); the name is always written next to the bar. */
  fill?: string | undefined;
}

interface HorizontalBarChartProps {
  bars: readonly HorizontalBar[];
  ariaLabel: string;
  /** Upper end of the value axis; `auto` follows the data. */
  max?: number | "auto";
  /** Counts: whole-number ticks only. */
  integer?: boolean;
  /** Axis ticks and the label at the end of each bar. */
  formatValue: (value: number) => string;
}

const ROW_HEIGHT = 40;
const AXIS_HEIGHT = 36;
const MARGIN = { top: 4, right: 56, bottom: 0, left: 0 };
const CATEGORY_AXIS = {
  type: "category",
  dataKey: "name",
  width: 200,
  tickLine: false,
  axisLine: { stroke: "var(--web-chart-axis)" },
  interval: 0,
} as const;
const BAR = {
  dataKey: "value",
  fill: "var(--web-chart-1)",
  maxBarSize: 26,
  radius: [0, 4, 4, 0] as [number, number, number, number],
  isAnimationActive: false,
};

/**
 * Ranked categories as horizontal bars with direct value labels (Recharts). Rows without a value
 * stay out of the drawing; the equivalent table lists them.
 */
export function HorizontalBarChart(props: HorizontalBarChartProps) {
  const { bars, ariaLabel, max = "auto", integer = false, formatValue } = props;
  const label = (value: unknown) => (typeof value === "number" ? formatValue(value) : "");
  return (
    <ChartContainer
      config={{ value: { label: ariaLabel, color: "var(--web-chart-1)" } }}
      height={bars.length * ROW_HEIGHT + AXIS_HEIGHT}
      role="img"
      aria-label={ariaLabel}
    >
      <BarChart data={[...bars]} layout="vertical" margin={MARGIN}>
        <CartesianGrid horizontal={false} stroke="var(--web-chart-grid)" />
        <XAxis
          type="number"
          domain={[0, max]}
          tickLine={false}
          tickFormatter={formatValue}
          allowDecimals={!integer}
        />
        <YAxis {...CATEGORY_AXIS} />
        <Bar {...BAR}>
          <LabelList dataKey="value" position="right" formatter={label} className="fill-ink" />
        </Bar>
      </BarChart>
    </ChartContainer>
  );
}
