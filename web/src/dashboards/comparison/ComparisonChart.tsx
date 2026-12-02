import { HorizontalBarChart } from "@/components/kit/HorizontalBarChart";
import { useFormatNumber } from "../../format/use-formatters";
import { centerColors, rowName } from "./comparison-format";
import type { BarRow } from "./comparison-format";

interface ComparisonChartProps {
  rows: readonly BarRow[];
  unit: string;
  ariaLabel: string;
  formatLabel?: (value: number) => string;
}

/** Horizontal bars, one color per center. Rows with no value are left out (they show in the table). */
export function ComparisonChart({ rows, unit, ariaLabel, formatLabel }: ComparisonChartProps) {
  const format = useFormatNumber();
  const colors = centerColors(rows);
  const bars = rows.flatMap((row) =>
    row.value === null
      ? []
      : [{ name: rowName(row), value: row.value, fill: colors.get(row.center_id) }],
  );
  return (
    <HorizontalBarChart
      bars={bars}
      ariaLabel={ariaLabel}
      max={unit === "percent" ? 100 : "auto"}
      integer={unit === "count"}
      formatValue={(value) =>
        formatLabel?.(value) ?? `${format(value)}${unit === "percent" ? " %" : ""}`
      }
    />
  );
}
