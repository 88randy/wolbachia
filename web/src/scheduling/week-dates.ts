/** Calendar-date helpers on `YYYY-MM-DD` strings (a day of the organization's calendar, no time zone). */
const DAY_MS = 86_400_000;
const WEEK_DAYS = 7;

function toDate(iso: string): Date {
  const [year = 1970, month = 1, day = 1] = iso.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function toIso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Invalid URL dates fall back to the organization's current calendar date. */
export function planningWeek(
  input: string | undefined,
  fallback: string,
  convention: string,
): string {
  const isValid =
    input !== undefined &&
    /^\d{4}-\d{2}-\d{2}$/.test(input) &&
    Number.isFinite(toDate(input).getTime()) &&
    toIso(toDate(input)) === input;
  return weekStartOf(isValid ? input : fallback, convention);
}

export function addDays(iso: string, days: number): string {
  return toIso(new Date(toDate(iso).getTime() + days * DAY_MS));
}

/** Today in the organization's time zone, as a calendar date. */
export function todayIn(timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());
}

/** First day of the epi week of `iso`: ISO weeks start on Monday, MMWR weeks on Sunday. */
export function weekStartOf(iso: string, convention: string): string {
  const weekday = (toDate(iso).getUTCDay() + 6) % WEEK_DAYS; // Monday = 0
  const offset = convention === "iso" ? weekday : (weekday + 1) % WEEK_DAYS;
  return addDays(iso, -offset);
}

export function daysOfWeek(start: string): string[] {
  return Array.from({ length: WEEK_DAYS }, (_, index) => addDays(start, index));
}

/** ISO/MMWR week one contains January 4; the week's middle day determines its year. */
export function weekNumberOf(iso: string, convention = "iso"): number {
  const start = weekStartOf(iso, convention);
  const year = toDate(addDays(start, 3)).getUTCFullYear();
  const first = weekStartOf(`${String(year)}-01-04`, convention);
  return Math.round((toDate(start).getTime() - toDate(first).getTime()) / (DAY_MS * WEEK_DAYS)) + 1;
}
