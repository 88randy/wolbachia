import { Link, useSearch } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { GROUP_LABELS } from "./w53-labels";
import type { ChartTableData } from "@/components/kit/ChartDataTable";
import type { HorizontalBar } from "@/components/kit/HorizontalBarChart";
import { countCells, countColumns } from "./w53-count-cells";
import { w53FigureSearch } from "./w53-links";
import type { W53Dashboard, W53GroupRow } from "./w53-query";

/**
 * Bars and table of the center/quadrant breakdown, from the same server page. A group opens the
 * dashboard narrowed to it; a center continues by quadrant.
 */
export function useW53Breakdown(breakdown: W53Dashboard["breakdown"]) {
  const { t } = useTranslation();
  const search = useSearch({ strict: false });
  const target = (row: W53GroupRow) =>
    w53FigureSearch(search, row.link_filters, { groupBy: "quadrant" });
  const header = t(GROUP_LABELS[breakdown.group_by]);
  const table: ChartTableData = {
    columns: countColumns({ key: "group", label: header }, t),
    rows: breakdown.results.map((row) => ({
      key: row.group_id,
      cells: {
        group: (
          <Link to="/dashboards/entomology" search={target(row)} className="text-action underline">
            {row.group_code}
          </Link>
        ),
        ...countCells(row, target(row), row.group_code),
      },
    })),
  };
  const bars: HorizontalBar[] = breakdown.results.flatMap((row) =>
    row.eggs_per_counted.value === null
      ? []
      : [{ name: row.group_code, value: row.eggs_per_counted.value }],
  );
  return { table, bars };
}
