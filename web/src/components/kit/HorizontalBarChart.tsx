/* eslint-disable max-lines-per-function -- declarative Recharts JSX; splitting it into one-use fragments would hurt readability. */
import { Bar, BarChart, CartesianGrid, LabelList, XAxis, YAxis } from "recharts";
import { ChartContainer } from "@/components/ui/chart";

export interface HorizontalBar {
  name: string;
  value: number;
  /** A chart token (`var(--web-chart-n)`); the name is always written next to the bar. */
  fill?: string;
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
const NAME_WIDTH = 200;
const MAX_BAR = 26;
const RADIUS: [number, number, number, number] = [0, 4, 4, 0];

/**
 * Ranked categories as horizontal bars with direct value labels (Recharts). Rows without a value
 * stay out of the drawing; the equivalent table lists them.
 */
export function HorizontalBarChart({
  bars,
  ariaLabel,
  max = "auto",
  integer = false,
  formatValue,
}: HorizontalBarChartProps) {
  const label = (value: unknown) => (typeof value === "number" ? formatValue(value) : "");
  return (
    <ChartContainer
      config={{ value: { label: ariaLabel, color: "var(--web-chart-1)" } }}
      height={bars.length * ROW_HEIGHT + AXIS_HEIGHT}
      role="img"
      aria-label={ariaLabel}
    >
      <BarChart
        data={[...bars]}
        layout="vertical"
        margin={{ top: 4, right: 56, bottom: 0, left: 0 }}
      >
        <CartesianGrid horizontal={false} stroke="var(--web-chart-grid)" />
        <XAxis
          type="number"
          domain={[0, max]}
          tickLine={false}
          axisLine={{ stroke: "var(--web-chart-grid)" }}
          tickFormatter={formatValue}
          allowDecimals={!integer}
        />
        <YAxis
          type="category"
          dataKey="name"
          width={NAME_WIDTH}
          tickLine={false}
          axisLine={{ stroke: "var(--web-chart-axis)" }}
          interval={0}
        />
        <Bar
          dataKey="value"
          fill="var(--web-chart-1)"
          maxBarSize={MAX_BAR}
          radius={RADIUS}
          isAnimationActive={false}
        >
          <LabelList dataKey="value" position="right" formatter={label} className="fill-ink" />
        </Bar>
      </BarChart>
    </ChartContainer>
  );
}
