import { useMemo, useState, useSyncExternalStore } from "react";
import { useServices } from "../../app/services-context.ts";
import { useLocale, useT } from "../../i18n/I18nProvider.tsx";
import { DEFAULT_TIME_ZONE } from "../../sync/format-time.ts";
import { calendarFormat } from "./calendar-format.ts";
import { calendarMapPoints, isMapDayKept } from "./calendar-map-points.ts";
import { useCalendar } from "./use-calendar.ts";
import { useDayLines } from "./use-day-lines.ts";
import type { MapPoint } from "../../maps/map-types.ts";
import { useDayLocation } from "../day/use-day-location.ts";
import { currentLocation } from "../day/location.ts";

function useCalendarMapFix(isKept: boolean) {
  const { day, auth } = useServices();
  const session = useSyncExternalStore(auth.subscribe, auth.getSnapshot);
  const state = useDayLocation(day.location, isKept && session.phase === "unlocked");
  const location = currentLocation(state, new Date());
  return location.kind === "granted" ? location.fix : null;
}

function useMapSelection(points: readonly MapPoint[], key: string) {
  const [selection, setSelection] = useState<{ key: string; id: string } | null>(null);
  return {
    selectedId:
      selection?.key === key && points.some((point) => point.id === selection.id)
        ? selection.id
        : null,
    select: (id: string) => {
      setSelection({ key, id });
    },
    deselect: () => {
      setSelection(null);
    },
  };
}

/** Reuses P33's guarded read and local/sync subscriptions; selection is owner and date bound. */
export function useCalendarMap(date: string) {
  const calendar = useCalendar(),
    t = useT(),
    locale = useLocale();
  const view = calendar.view,
    timeZone = view?.timeZone ?? DEFAULT_TIME_ZONE;
  const key = `${view?.identityKey ?? ""}|${date}`;
  const isKept = view !== null && isMapDayKept(view, date);
  const fix = useCalendarMapFix(isKept);
  const lines = useDayLines(isKept ? date : null, timeZone, view?.identityKey ?? null);
  const points = useMemo(
    () => (view ? calendarMapPoints({ view, date, locale, t, fix }) : []),
    [view, date, locale, t, fix],
  );
  const format = useMemo(() => calendarFormat(locale, timeZone), [locale, timeZone]);
  return {
    ...calendar,
    points,
    lines,
    isKept,
    title: t("mobile.calendar.routeTitle", { date: format.dayDate(date) }),
    ...useMapSelection(points, key),
  };
}
export type CalendarMapModel = ReturnType<typeof useCalendarMap>;
