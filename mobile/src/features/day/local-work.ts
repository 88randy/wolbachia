import type { SqlExecutor, SqlRow } from "../../db/sql.ts";
import { readText } from "../../db/sql.ts";
import type { LocalWork, LocalWorkOverlay, AssignedTask } from "./types.ts";
import { isWithinTaskWeek } from "./epi-week.ts";
import { LOCAL_WORK_QUERY } from "./local-work-queries.ts";
import { capturedWorkDetails, readCaptureDraft, workText } from "./local-work-details.ts";
function workOrigin(
  isCapture: boolean,
  taskId: string | null,
  ovitrapId: string | null,
): LocalWork["origin"] {
  if (isCapture) return "capture";
  return taskId !== null || ovitrapId !== null ? "legacy" : "unknown";
}
function localWork(row: SqlRow): LocalWork {
  const type = readText(row, "type");
  const action = type === "release.record" ? "release" : type.replace("ovitrap.", "");
  const capture = capturedWorkDetails(readCaptureDraft(row));
  const payload = JSON.parse(readText(row, "payload")) as Record<string, unknown>;
  const isCapture = capture.action === action && capture.capturedTime === row.device_time;
  const taskId = workText(payload.task_id) ?? workText(payload.schedule_task_id) ?? capture.taskId;
  const ovitrapId = workText(payload.ovitrap_id);
  return {
    eventId: readText(row, "id"),
    action,
    taskId,
    ovitrapId,
    status: readText(row, "local_status"),
    pointId: isCapture ? capture.pointId : null,
    captureDate: isCapture ? capture.captureDate : readText(row, "device_time").slice(0, 10),
    capturedTime: readText(row, "device_time"),
    result: isCapture ? capture.result : null,
    ovitrapCode: workText(row.ovitrap_code),
    origin: workOrigin(isCapture, taskId, ovitrapId),
  };
}
function draftWork(row: SqlRow): LocalWork {
  const capture = capturedWorkDetails(JSON.parse(readText(row, "draft")) as unknown);
  return {
    eventId: workText(capture.draft.eventId) ?? "",
    action: capture.action ?? "",
    pointId: capture.pointId,
    captureDate: capture.captureDate,
    capturedTime: capture.capturedTime,
    taskId: capture.taskId,
    ovitrapId: workText(capture.draft.ovitrapId),
    origin: "capture",
    status: "draft",
  };
}
/** Read-only provenance: capture history and the event envelope are never rewritten to add a task ID. */
export class OutboxWorkOverlay implements LocalWorkOverlay {
  readonly #db: SqlExecutor;
  constructor(db: SqlExecutor) {
    this.#db = db;
  }
  async read(): Promise<readonly LocalWork[]> {
    const rows = await this.#db.query(LOCAL_WORK_QUERY);
    return rows.map((row) => (typeof row.draft === "string" ? draftWork(row) : localWork(row)));
  }
}
function matchesCapture(task: AssignedTask, entry: LocalWork, epiWeek: string | null): boolean {
  if (entry.action !== task.action) return false;
  if (!isWithinTaskWeek(task.date, entry.captureDate, epiWeek)) return false;
  if (entry.origin === "capture") return entry.pointId !== null && entry.pointId === task.point_id;
  return (
    entry.origin === "legacy" &&
    task.ovitrap_id !== undefined &&
    entry.ovitrapId === task.ovitrap_id
  );
}
/**
 * A capture counts for the task with the same point/action due on or before it in the same epi
 * week (#374, ADR 180 as the backend). If tasks with different due dates match, the capture belongs
 * only to the latest due on or before it, so a later same-week task can still be completed; two
 * tasks with the same identity and due date are ambiguous and stay unlinked.
 */
export function taskWork(
  task: AssignedTask,
  work: readonly LocalWork[],
  scope: {
    readonly visibleTasks: readonly AssignedTask[];
    /** The organization's convention (profile), the same for every row, as the server uses. */
    readonly epiWeek: string | null;
  },
): readonly LocalWork[] {
  const matches = (candidate: AssignedTask, entry: LocalWork) =>
    matchesCapture(candidate, entry, scope.epiWeek);
  return work.filter((entry) => {
    if (entry.taskId !== null) return entry.taskId === task.id;
    if (!matches(task, entry)) return false;
    const dues = scope.visibleTasks
      .filter((candidate) => matches(candidate, entry))
      .map((candidate) => candidate.date);
    const latest = dues.reduce((max, due) => (due > max ? due : max), task.date);
    return task.date === latest && dues.filter((due) => due === latest).length === 1;
  });
}
