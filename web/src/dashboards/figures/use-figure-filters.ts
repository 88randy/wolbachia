import { useNavigate, useSearch } from "@tanstack/react-router";
import { localToday, readDashboardFilters, toDashboardSearch } from "../dashboard-filters";
import type { DashboardFilters, Period } from "../dashboard-filters";
import { useOrganizationTimeZone } from "../../format/use-time-zone";

export const FIGURES_PERIOD: Period = "4w";
export const FIGURE_FILTER_OPTIONS = { defaultPeriod: FIGURES_PERIOD, granularity: false } as const;

/**
 * Period, center and quadrant live in the URL (shareable); inclusive dates end today in the
 * organization's time zone. Extra search keys of the page (`metric`, `page`) survive a change
 * except `page`, which restarts with a new cohort.
 */
export function useFigureFilters(
  to: "/dashboards/operations" | "/dashboards/comparison" | "/dashboards/larval",
) {
  const timeZone = useOrganizationTimeZone();
  const search = useSearch({ strict: false });
  const navigate = useNavigate();
  const filters = readDashboardFilters(search, FIGURES_PERIOD);
  const change = (next: DashboardFilters) => {
    const { metric, group_by: group } = search;
    void navigate({
      to,
      search: {
        ...toDashboardSearch(next, FIGURES_PERIOD),
        ...(metric ? { metric } : {}),
        ...(group ? { group_by: group } : {}),
      },
    });
  };
  return { filters, change, today: localToday(timeZone), search };
}
