import { useTranslation } from "react-i18next";
import type { ChartTableData } from "@/components/kit/ChartDataTable";
import type { FigureComparison } from "./figure-query";
import { FigureValue } from "./FigureValue";
import { W56Delta } from "./W56Delta";

/** Metrics with a real ratio show their numerator and denominator; counts have no denominator. */
const RATIO_METRICS: readonly string[] = ["prevalence", "coverage", "fuel_litres_per_km"];

function columnsOf(comparison: FigureComparison) {
  return [
    ...(comparison.group_by === "quadrant"
      ? (["comparison.col.quadrant", "comparison.col.center"] as const)
      : (["comparison.col.center"] as const)),
    ...(RATIO_METRICS.includes(comparison.metric)
      ? (["figures.w56.denominator", "figures.w56.numerator"] as const)
      : []),
    "figures.w56.current",
    "figures.w56.previous",
    "figures.w56.change",
  ] as const;
}

/** The chart's rows as a table: every figure links to its source records. */
export function useW56Table(comparison: FigureComparison): ChartTableData {
  const { t } = useTranslation();
  const keys = columnsOf(comparison);
  const rows = comparison.results.map((row) => {
    const cells = {
      "comparison.col.quadrant": row.quadrant_code,
      "comparison.col.center": row.center_name,
      "figures.w56.denominator": <FigureValue figure={row.figure} part="denominator" />,
      "figures.w56.numerator": <FigureValue figure={row.figure} part="numerator" />,
      "figures.w56.current": <FigureValue figure={row.figure} />,
      "figures.w56.previous": <FigureValue figure={row.previous_figure} />,
      "figures.w56.change": <W56Delta row={row} />,
    };
    return { key: row.id, cells };
  });
  return {
    columns: keys.map((key) => ({
      key,
      label: t(key),
      numeric: key.startsWith("figures."),
    })),
    rows,
  };
}
