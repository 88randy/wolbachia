import type { MessageKey } from "@wolbachia/i18n";
import type { Locale } from "@wolbachia/i18n";
import type { MapPoint } from "../../maps/map-types.ts";
import { MAP_ACTIONS, MAP_STATUSES } from "../../maps/task-map-presentation.ts";
import { hasCoordinates } from "./assignment-parser.ts";
import type { DayTask } from "./domain.ts";
import { displayPointCode } from "./point-code.ts";

function captureFields(row: DayTask, locale: Locale) {
  return {
    dueDate: row.task.date,
    ovitrapCode: row.ovitrapCode,
    lastCaptureTime: row.lastCaptureTime,
    lastCaptureResult: locale === "en" ? row.lastCaptureResult?.en : row.lastCaptureResult?.es,
    distanceM: row.distanceM,
  };
}

function statusOf(row: DayTask) {
  if (row.mapStatus) return row.mapStatus;
  if (row.completion === "complete") return "sent";
  return row.completion === "unknown" ? "unknown" : "pending";
}

/** Route points that have coordinates, as map points: status is always icon plus words. */
export function toMapPoints(
  rows: readonly DayTask[],
  translate: (key: MessageKey) => string,
  locale: Locale = "es-MX",
): readonly MapPoint[] {
  return rows.flatMap((row) => {
    if (!hasCoordinates(row.task)) return [];
    const status = statusOf(row);
    const state = MAP_STATUSES[status];
    const action = MAP_ACTIONS[row.task.action];
    return [
      {
        id: row.task.id,
        lat: row.task.lat,
        lng: row.task.lng,
        label: displayPointCode(row.task.point_code),
        statusLabel: translate(state.key),
        tone: state.tone,
        icon: state.icon,
        status,
        actionLabel: translate(action.key),
        actionIcon: action.icon,
        isPending: row.completion !== "complete",
        isStartable: row.completion !== "complete",
        ...captureFields(row, locale),
      },
    ];
  });
}

/** Only the quadrants of today's tasks: the map never shows the rest of the organization. */
export function zonesOfTasks<Zone extends { readonly id: string }>(
  zones: readonly Zone[],
  rows: readonly DayTask[],
): readonly Zone[] {
  const mine = new Set(rows.map((row) => row.task.quadrant_id));
  return zones.filter((zone) => mine.has(zone.id));
}
