import type { Locale, MessageKey } from "@wolbachia/i18n";
import type { MapPoint } from "../../maps/map-types.ts";
import { distanceToPoint } from "../../maps/map-distance.ts";
import {
  MAP_ACTIONS,
  MAP_STATUSES,
  mapStatusForDelivery,
} from "../../maps/task-map-presentation.ts";
import { captureLocalDate } from "../day/capture-local-date.ts";
import type { HistoryEntry } from "../history/domain.ts";
import type { CalendarView } from "./service.ts";

/** A retained day can have no track or captures; missing geometry does not prove pruning. */
export function isMapDayKept(view: CalendarView, date: string): boolean {
  return date <= view.today && view.days.some((day) => day.date === date && day.isInWindow);
}
function workedEntries(view: CalendarView, date: string): readonly HistoryEntry[] {
  const entries = view.workedEntries ?? [];
  const voided = new Set(
    entries
      .filter((entry) => entry.kind === "record.void" && entry.status !== "rejected")
      .map((entry) => entry.voidsId),
  );
  const latest = new Map<string, HistoryEntry>();
  for (const entry of entries) {
    const point = entry.mapPoint;
    if (!point || !isWorkedOnDay(entry, date, view.timeZone) || voided.has(entry.id)) continue;
    const key = `${point.pointId}:${point.action}`;
    const previous = latest.get(key);
    if (!previous || point.captureTime > (previous.mapPoint?.captureTime ?? ""))
      latest.set(key, entry);
  }
  return [...latest.values()];
}
function isWorkedOnDay(entry: HistoryEntry, date: string, timeZone: string): boolean {
  return (
    entry.mapPoint !== undefined &&
    entry.mapPoint !== null &&
    entry.status !== "voided" &&
    captureLocalDate(entry.mapPoint.captureTime, timeZone) === date
  );
}
/** Allows the calendar's map action even when a worked day has no retained track line. */
export function hasWorkedMapPoints(view: CalendarView | null, date: string | null): boolean {
  return (
    view !== null &&
    date !== null &&
    view.isHistoryAvailable &&
    isMapDayKept(view, date) &&
    workedEntries(view, date).length > 0
  );
}
/** One final marker per point and action, never an unrelated server decision's date or GPS. */
interface MapInput {
  readonly view: CalendarView;
  readonly date: string;
  readonly locale: Locale;
  readonly t: (key: MessageKey) => string;
  readonly fix?: { readonly lat: number; readonly lng: number } | null;
}
export function calendarMapPoints(input: MapInput): readonly MapPoint[] {
  if (!isMapDayKept(input.view, input.date) || !input.view.isHistoryAvailable) return [];
  return workedEntries(input.view, input.date).flatMap((entry) => {
    const point = entry.mapPoint;
    if (!point) return [];
    const status = mapStatusForDelivery(entry.status),
      state = MAP_STATUSES[status];
    const action = MAP_ACTIONS[point.action];
    return [
      {
        id: entry.id,
        lat: point.lat,
        lng: point.lng,
        label: point.code,
        status,
        statusLabel: input.t(state.key),
        tone: state.tone,
        icon: state.icon,
        actionIcon: action.icon,
        actionLabel: input.t(action.key),
        isStartable: false,
        distanceM: input.fix ? distanceToPoint(point, input.fix) : null,
        ...captureDetails(entry, input.locale, input.t(state.key)),
      },
    ];
  });
}

function captureDetails(entry: HistoryEntry, locale: Locale, fallback: string) {
  return {
    dueDate: entry.mapPoint?.dueDate,
    ovitrapCode: entry.mapPoint?.ovitrapCode,
    lastCaptureTime: entry.mapPoint?.captureTime,
    lastCaptureResult: entry.observation?.[locale === "en" ? "en" : "es"] ?? fallback,
  };
}
