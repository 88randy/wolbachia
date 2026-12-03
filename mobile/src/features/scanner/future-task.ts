import type { SqlExecutor } from "../../db/sql.ts";
import { readText } from "../../db/sql.ts";
import { captureLocalDate } from "../day/capture-local-date.ts";
import { isWithinTaskWeek } from "../day/epi-week.ts";
import type { AssignedTask } from "../day/types.ts";
import type { LifecycleSourceTurn } from "../ovitrap-lifecycle/types.ts";
import type { ScannerResource } from "./resource-source.ts";
import type { ChecklistItem } from "../shift-open/domain.ts";
import { readItemList } from "../ovitrap-check/snapshots.ts";

export interface FutureTaskWarning {
  readonly taskId: string;
  readonly dueDate: string;
  /** The downloaded `early-capture-reason` choices (#391); empty in catalogs stored before it. */
  readonly reasons: readonly ChecklistItem[];
}

/** The stored catalog's `early-capture-reason` items; none before the catalog has them. */
async function readEarlyReasons(
  db: SqlExecutor,
  turn: LifecycleSourceTurn,
): Promise<readonly ChecklistItem[]> {
  const [stored] = await turn.write(() =>
    db.query(
      "SELECT json_extract(value,'$.catalog.earlyReasons') AS reasons FROM kv WHERE key='ovitrap_snapshots'",
    ),
  );
  const reasons = stored?.reasons;
  return typeof reasons === "string" ? readItemList(JSON.parse(reasons)) : [];
}

/** Current downloaded tasks supply a warning only, never capture permission; the server decides review. */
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
  if (!future) return null;
  return { taskId: future.id, dueDate: future.date, reasons: await readEarlyReasons(db, turn) };
}
