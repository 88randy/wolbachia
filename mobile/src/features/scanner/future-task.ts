import type { SqlExecutor } from "../../db/sql.ts";
import { readText } from "../../db/sql.ts";
import { captureLocalDate } from "../day/capture-local-date.ts";
import { isWithinTaskWeek } from "../day/epi-week.ts";
import type { AssignedTask } from "../day/types.ts";
import type { LifecycleSourceTurn } from "../ovitrap-lifecycle/types.ts";
import type { ScannerResource } from "./resource-source.ts";

export interface FutureTaskWarning {
  readonly taskId: string;
  readonly dueDate: string;
}

/** Current downloaded tasks supply a warning only, never capture permission or a payload field. */
export async function readFutureTask(input: {
  readonly db: SqlExecutor;
  readonly turn: LifecycleSourceTurn;
  readonly resource: ScannerResource;
  readonly now: Date;
}): Promise<FutureTaskWarning | null> {
  const { db, turn, resource, now } = input;
  if (resource.kind !== "ovitrap") return null;
  const source = await turn.resolve({ kind: "new", ovitrapId: resource.id });
  const rows = await turn.write(() =>
    db.query(
      `SELECT payload FROM day_assignment WHERE removed=0
      AND json_extract(payload,'$.point_id')=? AND json_extract(payload,'$.courier')=?
      AND json_extract(payload,'$.action')='check' AND json_type(payload,'$.isCompleted')='false'`,
      [source.point.id, turn.handle.owner.userId],
    ),
  );
  const tasks = rows.map((row) => JSON.parse(readText(row, "payload")) as AssignedTask);
  const today = captureLocalDate(now.toISOString(), source.organization.timezone);
  if (today === null) return null;
  if (tasks.some((task) => isWithinTaskWeek(task.date, today, source.organization.epi_week)))
    return null;
  const future = tasks
    .filter((task) => task.date > today)
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  return future ? { taskId: future.id, dueDate: future.date } : null;
}
