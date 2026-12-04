import type { ChartData } from "./chart-data";
import type { W53TrendWeek } from "./w53-query";

const API_EPI_WEEK = /^\d{4}-W(\d{2})$/;

/** `W45` from the API's `2026-W45`; the week is never derived from dates here. */
export function weekNumber(label: string): number | null {
  const match = API_EPI_WEEK.exec(label);
  return match?.[1] === undefined ? null : Number(match[1]);
}

/**
 * The trend line: eggs per counted paddle for each week, oldest first. A week without readings
 * (or without a counted paddle) has no value, so the line shows a gap there, never a zero.
 */
export function w53TrendChart(
  trend: readonly W53TrendWeek[],
  label: (week: W53TrendWeek) => string,
): ChartData {
  return {
    rows: trend.map((week) => ({
      x: label(week),
      s0: week.readings === 0 ? null : week.eggs_per_counted.value,
      s0n: week.counted,
    })),
    series: [
      {
        dataKey: "s0",
        bandKey: null,
        source: {
          key: "eggs_per_counted",
          label: { code: "analytics.w53.average", params: {} },
          points: [],
        },
      },
    ],
  };
}
