import { epiWeekOf } from "./epi-week";
import type { EpiConvention } from "./epi-week";
import { localToday } from "./dashboard-filters";

export const W53_PAGE_SIZE = 25;
/** The trend shows this many epi weeks ending at the selected one. */
export const W53_TREND_WEEKS = 8;
export const W53_GROUPS = ["quadrant", "center"] as const;
export type W53Group = (typeof W53_GROUPS)[number];
export const W53_WEEK_PATTERN = "[0-9]{4}-W(0[1-9]|[1-4][0-9]|5[0-3])";
const WEEK = new RegExp(`^${W53_WEEK_PATTERN}$`);

/** The dashboard as it opens: no area filter, first pages, quadrant breakdown. */
export const W53_DEFAULT_VIEW = {
  center: "",
  quadrant: "",
  page: 1,
  groupBy: "quadrant",
  breakdownPage: 1,
} as const;

export interface W53Filters {
  week: string;
  center: string;
  quadrant: string;
  page: number;
  groupBy: W53Group;
  breakdownPage: number;
  view?: "table";
}

function pageOf(value: unknown): number {
  const page = Number(value);
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
}

/** The visible default follows the organization's local day and epi-week convention. */
export function currentW53Week(timeZone: string, convention: EpiConvention): string {
  const week = epiWeekOf(localToday(timeZone), convention);
  if (week === null) throw new Error("Could not determine the organization's epi week");
  return `${String(week.year)}-W${String(week.week).padStart(2, "0")}`;
}

/** Read supported dashboard filters and validate week/page syntax before requesting data. */
export function readW53Filters(
  search: Readonly<Record<string, unknown>>,
  defaultWeek: string,
): W53Filters {
  const week =
    typeof search.week === "string" && WEEK.test(search.week) ? search.week : defaultWeek;
  return {
    week,
    center: typeof search.center === "string" ? search.center : "",
    quadrant: typeof search.quadrant === "string" ? search.quadrant : "",
    page: pageOf(search.page),
    groupBy: search.group_by === "center" ? "center" : "quadrant",
    breakdownPage: pageOf(search.breakdown_page),
    ...(search.view === "table" ? { view: "table" } : {}),
  };
}

export function w53Search(filters: W53Filters): Record<string, string> {
  return {
    week: filters.week,
    ...(filters.center ? { center: filters.center } : {}),
    ...(filters.quadrant ? { quadrant: filters.quadrant } : {}),
    ...(filters.page > 1 ? { page: String(filters.page) } : {}),
    ...(filters.groupBy === "center" ? { group_by: "center" } : {}),
    ...(filters.breakdownPage > 1 ? { breakdown_page: String(filters.breakdownPage) } : {}),
    ...(filters.view === "table" ? { view: "table" } : {}),
  };
}
