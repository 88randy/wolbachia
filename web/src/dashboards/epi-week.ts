/** Epidemiological week numbers, mirroring `core.time.epi_week_label` of the backend. */
export type EpiConvention = "iso" | "mmwr";

const DAY_MS = 86_400_000;
const WEEK_MS = 7 * DAY_MS;
const FOUR = 4;
const LAST_DAY_OFFSET = 6 * DAY_MS;

function utcDay(isoDate: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (match === null) return null;
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
}

/** Monday = 0 (as Python's `weekday()`). */
function weekday(day: Date): number {
  return (day.getUTCDay() + 6) % 7;
}

function epiWeekStart(day: Date, convention: EpiConvention): Date {
  const offset = convention === "iso" ? 0 : 1;
  return new Date(day.getTime() - ((weekday(day) + offset) % 7) * DAY_MS);
}

export interface EpiWeek {
  year: number;
  week: number;
}

export interface EpiWeekRange {
  start: Date;
  end: Date;
  previous: string;
  next: string;
}

/** One retained label may only be valid under the organization's previous convention. */
function resolveWeekStart(label: string, convention: EpiConvention): Date | null {
  if (!/^\d{4}-W\d{2}$/.test(label)) return null;
  const year = Number(label.slice(0, 4));
  const week = Number(label.slice(6));
  const first = epiWeekStart(new Date(Date.UTC(year, 0, FOUR)), convention);
  const start = new Date(first.getTime() + (week - 1) * WEEK_MS);
  return formatEpiWeek(start, convention) === label ? start : null;
}

function formatEpiWeek(day: Date, convention: EpiConvention): string {
  const week = epiWeekOf(day.toISOString().slice(0, 10), convention);
  if (week === null) throw new Error("Could not determine the epi week");
  return `${String(week.year)}-W${String(week.week).padStart(2, "0")}`;
}

/** Calendar dates in the organization convention; UTC only encodes them without zone drift. */
export function epiWeekRange(label: string, convention: EpiConvention): EpiWeekRange | null {
  const alternate = convention === "iso" ? "mmwr" : "iso";
  const primary = resolveWeekStart(label, convention);
  const start = primary ?? resolveWeekStart(label, alternate);
  if (start === null) return null;
  const resolved = primary === null ? alternate : convention;
  return {
    start,
    end: new Date(start.getTime() + LAST_DAY_OFFSET),
    previous: formatEpiWeek(new Date(start.getTime() - WEEK_MS), resolved),
    next: formatEpiWeek(new Date(start.getTime() + WEEK_MS), resolved),
  };
}

/** The week (at least four days in week one) a calendar date falls in; null for a bad date. */
export function epiWeekOf(isoDate: string, convention: EpiConvention): EpiWeek | null {
  const day = utcDay(isoDate);
  if (day === null) return null;
  const firstWeek = (year: number) => epiWeekStart(new Date(Date.UTC(year, 0, FOUR)), convention);
  let year = day.getUTCFullYear();
  if (day < firstWeek(year)) year -= 1;
  else if (day >= firstWeek(year + 1)) year += 1;
  const week =
    Math.floor((epiWeekStart(day, convention).getTime() - firstWeek(year).getTime()) / WEEK_MS) + 1;
  return { year, week };
}
