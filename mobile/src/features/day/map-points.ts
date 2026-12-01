import type { Locale } from "@wolbachia/i18n";
import type { MapPoint } from "../../maps/map-types.ts";
import { MAP_ACTIONS, MAP_STATUSES } from "../../maps/task-map-presentation.ts";
import { hasCoordinates } from "./assignment-parser.ts";
import type { DayTask } from "./domain.ts";
import { displayPointCode } from "./point-code.ts";
import { timingMessage } from "./task-timing.ts";
import type { Translate } from "../../i18n/translate.ts";

function captureFields(row: DayTask, locale: Locale, translate: Translate) {
  const timing = timingMessage(row, locale);
  return {
    timingLabel: timing ? translate(timing.key, timing.params) : null,
    timingTone: row.timing?.kind === "future" ? ("info" as const) : ("warning" as const),
    riskLabel: row.task.risk === "high" ? translate("mobile.day.highRisk") : null,
    blockLabel: row.task.block_code
      ? translate("mobile.day.block", { code: row.task.block_code })
      : null,
    dueDate: row.currentDate === undefined ? row.task.date : row.currentDate,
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
  translate: Translate,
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
        isStartable: row.completion !== "complete" && row.timing?.canStart !== false,
        ...captureFields(row, locale, translate),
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
