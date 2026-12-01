import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import * as Location from "expo-location";
import { useServices } from "../../app/services-context.ts";
import { useLocale, useT } from "../../i18n/I18nProvider.tsx";
import { DEFAULT_TIME_ZONE } from "../../sync/format-time.ts";
import { calendarFormat } from "./calendar-format.ts";
import { calendarMapPoints, isMapDayKept } from "./calendar-map-points.ts";
import { useCalendar } from "./use-calendar.ts";
import { useDayLines } from "./use-day-lines.ts";
import type { MapPoint } from "../../maps/map-types.ts";
import { useLocationGranted } from "../../maps/use-location-granted.ts";
import { FIX_FRESHNESS_MS } from "../day/location.ts";
import { withRelativeMapDates } from "../../maps/map-relative-date.ts";

async function cachedMapFix() {
  const position = await Location.getLastKnownPositionAsync({ maxAge: FIX_FRESHNESS_MS });
  return position ? { lat: position.coords.latitude, lng: position.coords.longitude } : null;
}

/** Historical distance may read a cached fix, but never prompts or starts a GPS watch. */
function useCalendarMapFix(isKept: boolean) {
  const { auth } = useServices();
  const session = useSyncExternalStore(auth.subscribe, auth.getSnapshot);
  const isGranted = useLocationGranted();
  const canRead = isKept && isGranted && session.phase === "unlocked";
  const [fix, setFix] = useState<Awaited<ReturnType<typeof cachedMapFix>>>(null);
  useEffect(() => {
    let isActive = true;
    setFix(null);
    if (canRead)
      void cachedMapFix()
        .then((next) => {
          if (isActive) setFix(next);
        })
        .catch(() => {
          if (isActive) setFix(null);
        });
    return () => {
      isActive = false;
    };
  }, [canRead]);
  return canRead ? fix : null;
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
    () =>
      view
        ? withRelativeMapDates(calendarMapPoints({ view, date, locale, t, fix }), {
            today: view.today,
            locale,
          })
        : [],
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
