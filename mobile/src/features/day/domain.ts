import type { AssignedTask, CachedTask, LocalWork } from "./types.ts";
import { hasCoordinates } from "./assignment-parser.ts";
import { currentLocation } from "./location.ts";
import type { LocationState, LocationFix } from "./location.ts";
import { taskWork } from "./local-work.ts";
import { mapStatusForDelivery } from "../../maps/task-map-presentation.ts";
import type { MapTaskStatus } from "../../maps/task-map-presentation.ts";
import { distanceToPoint } from "../../maps/map-distance.ts";
import type { TaskTiming } from "./task-timing.ts";
function distance(task: AssignedTask, fix: LocationFix): number | null {
  if (!hasCoordinates(task)) return null;
  return distanceToPoint(task, fix);
}
export interface DayTask extends CachedTask {
  readonly timing?: TaskTiming;
  readonly mapStatus?: MapTaskStatus;
  readonly lastCaptureTime?: string | null;
  readonly lastCaptureResult?: LocalWork["result"];
  readonly ovitrapCode?: string | null;
  readonly distanceM: number | null;
  readonly completion: "complete" | "pending" | "unknown";
  readonly delivery: {
    readonly hasPendingUpload: boolean;
    readonly hasServerReceipt: boolean;
    readonly hasRejectedReceipt: boolean;
    readonly isReviewPending: boolean;
  };
}
function overlay(
  row: CachedTask,
  captures: readonly LocalWork[],
  fix: LocationFix | null,
): DayTask {
  return {
    ...row,
    ...mapCaptureDetails(row, captures),
    distanceM: fix === null ? null : distance(row.task, fix),
    completion:
      row.serverCompletion === true
        ? "complete"
        : row.serverCompletion === false
          ? "pending"
          : "unknown",
    delivery: {
      hasPendingUpload: captures.some((entry) =>
        ["pending", "sending", "error"].includes(entry.status),
      ),
      hasServerReceipt: captures.some((entry) =>
        ["sent", "in_review", "rejected"].includes(entry.status),
      ),
      hasRejectedReceipt: captures.some((entry) => entry.status === "rejected"),
      isReviewPending: captures.some((entry) => entry.status === "in_review"),
    },
  };
}
function mapCaptureDetails(row: CachedTask, captures: readonly LocalWork[]) {
  const latest = (entries: readonly LocalWork[]) =>
    [...entries].sort(
      (left, right) =>
        (right.capturedTime ?? "").localeCompare(left.capturedTime ?? "") ||
        right.eventId.localeCompare(left.eventId),
    )[0];
  const draft = latest(captures.filter((entry) => entry.status === "draft"));
  const capture = latest(captures.filter((entry) => entry.status !== "draft"));
  const current = draft ?? capture;
  const fallback = completionMapStatus(row.serverCompletion);
  return {
    mapStatus: current ? mapStatusForDelivery(current.status) : fallback,
    lastCaptureTime: capture?.capturedTime ?? null,
    lastCaptureResult: capture?.result ?? null,
    ovitrapCode: row.ovitrapCode ?? current?.ovitrapCode ?? null,
  };
}
function completionMapStatus(completion: boolean | null): MapTaskStatus {
  if (completion === true) return "sent";
  return completion === false ? "pending" : "unknown";
}
function compare(left: DayTask, right: DayTask): number {
  const risk = Number(right.task.risk === "high") - Number(left.task.risk === "high");
  return (
    risk ||
    (left.distanceM ?? Infinity) - (right.distanceM ?? Infinity) ||
    left.task.point_code.localeCompare(right.task.point_code)
  );
}
/** Server completion alone decides progress; local capture/delivery never supplies a verdict. */
export function buildDay(input: {
  readonly tasks: readonly CachedTask[];
  readonly work: readonly LocalWork[];
  readonly location: LocationState;
  readonly now: Date;
  /** Organization epi-week convention (profile): weekly tasks take captures all week (#374). */
  readonly epiWeek: string | null;
}) {
  const location = currentLocation(input.location, input.now);
  const fix = location.kind === "granted" ? location.fix : null;
  const visible = input.tasks.map((row) => row.task);
  const tasks = input.tasks
    .map((row) =>
      overlay(
        row,
        taskWork(row.task, input.work, { visibleTasks: visible, epiWeek: input.epiWeek }),
        fix,
      ),
    )
    .sort(compare);
  return {
    tasks,
    location,
    pendingTasks: tasks.filter((row) => row.completion !== "complete"),
    closedTasks: [] as DayTask[],
    completedTasks: tasks.filter((row) => row.completion === "complete"),
    completed: tasks.filter((row) => row.completion === "complete").length,
    total: tasks.length,
  };
}
/** Scanner routing stays inside explicitly downloaded assignments. No server lookup. */
export function findAssignedTaskByPointCode(
  code: string,
  tasks: readonly CachedTask[],
): AssignedTask | null {
  const pointCode = code.trim();
  return (
    tasks.find(
      ({ task }) =>
        task.point_code === pointCode ||
        task.point_code === `${pointCode}:${task.action}:${task.date}`,
    )?.task ?? null
  );
}

export type LocatedDayTask = DayTask & {
  readonly task: AssignedTask & { readonly lat: number; readonly lng: number };
};
/** Missing point enrichment means list-only work, never a marker at fabricated coordinates. */
export function mapTasks(rows: readonly DayTask[]): readonly LocatedDayTask[] {
  return rows.filter((row): row is LocatedDayTask => hasCoordinates(row.task));
}
