import type { MessageKey } from "@wolbachia/i18n";
import type { ReactNode } from "react";
import type { ChartTableColumn } from "@/components/kit/ChartDataTable";
import { NumberCell } from "@/components/kit/NumberCell";
import { W53MetricValue } from "./W53MetricValue";
import type { W53Dashboard } from "./w53-query";

type Counts = W53Dashboard["totals"] & { readings?: number };
const COUNTS = ["counted", "positive", "eggs"] as const;

/** The count columns of the trend and breakdown tables, after the row header. */
export const COUNT_COLUMNS: readonly [string, MessageKey][] = [
  ["counted", "analytics.w53.counted"],
  ["positive", "analytics.w53.positive"],
  ["eggs", "analytics.w53.eggs"],
  ["average", "analytics.w53.average"],
];

export function countColumns(
  header: ChartTableColumn,
  label: (key: MessageKey) => string,
): ChartTableColumn[] {
  return [
    header,
    ...COUNT_COLUMNS.map(([key, text]) => ({ key, label: label(text), numeric: true })),
  ];
}

/**
 * Each count opens the dashboard narrowed to its row (block table open); a row without readings
 * shows "—" instead of zeros.
 */
export function countCells(
  row: Counts,
  search: Record<string, string>,
  name: string,
): Record<string, ReactNode> {
  const hasData = row.readings !== 0;
  const link = { to: "/dashboards/entomology" as const, search: { ...search, view: "table" } };
  const cells: Record<string, ReactNode> = {
    average: hasData ? <W53MetricValue metric={row.eggs_per_counted} /> : "—",
  };
  for (const field of COUNTS)
    cells[field] = hasData ? <NumberCell value={row[field]} link={link} filter={name} /> : "—";
  return cells;
}
