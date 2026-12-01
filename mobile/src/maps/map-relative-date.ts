import type { MapPoint } from "./map-types.ts";

const DAY_MS = 86_400_000;

/** The caller supplies today's organization date; UTC subtraction cannot cross a DST gap. */
export function relativeMapDate(date: string, today: string, locale: string) {
  const days = (Date.parse(`${date}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / DAY_MS;
  return days === 0 || days === -1
    ? new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(days, "day")
    : null;
}

export function withRelativeMapDates(
  points: readonly MapPoint[],
  context: { readonly today: string | null; readonly locale: string },
) {
  return points.map((point) => ({
    ...point,
    dueDateLabel:
      point.dueDate && context.today
        ? relativeMapDate(point.dueDate, context.today, context.locale)
        : null,
  }));
}
