import type { Translate } from "../i18n/translate.ts";
import type { MapPoint } from "./map-types.ts";

const DAY_MS = 86_400_000;

/** The caller supplies today's organization date; UTC subtraction cannot cross a DST gap. */
export function relativeMapDate(date: string, today: string, t: Translate) {
  const days = (Date.parse(`${date}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / DAY_MS;
  if (days === 0) return t("mobile.map.dueToday");
  return days === -1 ? t("mobile.map.dueYesterday") : null;
}

export function withRelativeMapDates(
  points: readonly MapPoint[],
  context: { readonly today: string | null; readonly t: Translate },
) {
  return points.map((point) => ({
    ...point,
    dueDateLabel:
      point.dueDate && context.today
        ? relativeMapDate(point.dueDate, context.today, context.t)
        : null,
  }));
}
