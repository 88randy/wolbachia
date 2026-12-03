import { useSearch } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import type { ChartTableData } from "@/components/kit/ChartDataTable";
import { countCells, countColumns } from "./w53-count-cells";
import { w53FigureSearch } from "./w53-links";
import type { W53TrendWeek } from "./w53-query";
import { w53TrendChart, weekNumber } from "./w53-trend";
import { W53TrendWeekCell } from "./W53TrendWeekCell";

/** The trend line and its table share the server rows: one per week, gaps included. */
export function useW53Trend(trend: readonly W53TrendWeek[]) {
  const { t } = useTranslation();
  const search = useSearch({ strict: false });
  const name = (week: W53TrendWeek) => {
    const number = weekNumber(week.week);
    return number === null ? week.week : t("analytics.epiWeek", { week: number });
  };
  const label = (week: W53TrendWeek) =>
    week.partial_week ? t("analytics.w53.trendPartial", { week: name(week) }) : name(week);
  const table: ChartTableData = {
    columns: countColumns({ key: "week", label: t("analytics.w53.week") }, t),
    rows: trend.map((week) => ({
      key: week.week,
      cells: {
        week: <W53TrendWeekCell week={week} />,
        ...countCells(week, w53FigureSearch(search, week.link_filters), week.week),
      },
    })),
  };
  return { chart: w53TrendChart(trend, label), table };
}
