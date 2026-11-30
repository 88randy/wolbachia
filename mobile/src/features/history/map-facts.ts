import type { SqlRow } from "../../db/sql.ts";
import type { OutboxEvent } from "../../outbox/outbox-event.ts";
import type { AssignedTask } from "../day/types.ts";
import { captureLocalDate } from "../day/capture-local-date.ts";
import { taskWork } from "../day/local-work.ts";
import { text } from "./domain.ts";
import type { HistoryMapPoint, HistoryEntry } from "./domain.ts";

const ACTIONS: Readonly<Record<string, AssignedTask["action"]>> = {
  "ovitrap.place": "place",
  "ovitrap.check": "check",
  "ovitrap.replace": "replace",
  "ovitrap.relocate": "relocate",
  "ovitrap.remove": "remove",
  "release.record": "release",
};
const object = (value: unknown): object | null =>
  typeof value === "object" && value !== null ? value : null;
const nested = (value: object | null, key: string) =>
  value === null ? null : object(Reflect.get(value, key));
function captureOf(row: SqlRow): object | null {
  const value = [row.capture, row.lifecycle_capture, row.release_capture].find(
    (candidate) => typeof candidate === "string",
  );
  return typeof value === "string" ? object(JSON.parse(value)) : null;
}
function coordinates(point: object | null): { lat: number; lng: number } | null {
  if (point === null) return null;
  const location: unknown = Reflect.get(point, "location");
  const lat: unknown = Array.isArray(location) ? location[1] : Reflect.get(point, "lat");
  const lng: unknown = Array.isArray(location) ? location[0] : Reflect.get(point, "lng");
  return typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
    ? { lat, lng }
    : null;
}
function currentPoint(resources: readonly object[], id: string | null | undefined) {
  return (
    resources.find(
      (row) =>
        text(row, "id") === id &&
        text(row, "block_id") !== null &&
        Reflect.get(row, "_available") !== false,
    ) ?? null
  );
}
function pointForIdentity(
  archived: object | null,
  id: string | null | undefined,
  resources: readonly object[],
) {
  return archived && text(archived, "id") === id && coordinates(archived)
    ? archived
    : currentPoint(resources, id);
}
function pointOf(event: OutboxEvent, capture: object | null, resources: readonly object[]) {
  const archived = nested(capture, "point");
  const trapId = text(event.envelope.payload, "ovitrap_id");
  const trap = resources.find((row) => text(row, "id") === trapId);
  const task = nested(nested(capture, "pins"), "task");
  const id =
    text(event.envelope.payload, "sampling_point_id") ??
    text(event.envelope.payload, "point_id") ??
    (archived && text(archived, "id")) ??
    (task && text(task, "point_id")) ??
    (trap && text(trap, "sampling_point_id"));
  return {
    id,
    point: pointForIdentity(archived, id, resources),
    trap,
    task,
  };
}
/** Missing point identity/position stays unavailable; event GPS is never a point location. */
export function readHistoryMapPoint(input: {
  readonly event: OutboxEvent;
  readonly row: SqlRow;
  readonly resources: readonly object[];
}): HistoryMapPoint | null {
  const { event, row, resources } = input;
  const action = ACTIONS[event.envelope.type];
  if (!action || event.envelope.voids_event_id) return null;
  const capture = captureOf(row);
  const { id, point, trap, task } = pointOf(event, capture, resources);
  const position = coordinates(point);
  const code = point && text(point, "code");
  if (!id || !code || !position) return null;
  return {
    pointId: id,
    code,
    ...position,
    action,
    dueDate: task ? text(task, "due_date") : null,
    ovitrapCode: trap ? text(trap, "code") : null,
    captureTime: event.envelope.device_time,
  };
}

/** Uses the existing unique weekly task matcher; retained history never grants task authority. */
interface MapContext {
  readonly timeZone: string;
  readonly epiWeek: string | null;
}
export function withMapDueDates(
  entries: readonly HistoryEntry[],
  tasks: readonly AssignedTask[],
  context: MapContext,
): readonly HistoryEntry[] {
  return entries.map((entry) => {
    const point = entry.mapPoint;
    if (!point || point.dueDate !== null) return entry;
    const work = {
      eventId: entry.id,
      pointId: point.pointId,
      action: point.action,
      captureDate: captureLocalDate(point.captureTime, context.timeZone),
      origin: "capture" as const,
      taskId: null,
      ovitrapId: null,
      status: entry.status,
    };
    const matching = tasks.filter(
      (task) =>
        taskWork(task, [work], {
          visibleTasks: tasks,
          epiWeek: context.epiWeek,
        }).length > 0,
    );
    return matching.length === 1
      ? { ...entry, mapPoint: { ...point, dueDate: matching[0]?.date ?? null } }
      : entry;
  });
}
