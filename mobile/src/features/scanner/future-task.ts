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

/**
 * The `early-capture-reason` items of the catalog the capture will send. A pending draft of
 * this ovitrap keeps its own catalog (its envelope sends that `catalog_version`), so its list
 * wins over the newer download; a catalog without the list offers none (#391).
 */
async function readEarlyReasons(
  db: SqlExecutor,
  turn: LifecycleSourceTurn,
  ovitrapId: string,
): Promise<readonly ChecklistItem[]> {
  const [draft] = await turn.write(() =>
    db.query(
      `SELECT json_extract(draft,'$.catalog.earlyReasons') AS reasons FROM ovitrap_draft
      WHERE slot=1 AND event_id IS NULL AND json_extract(draft,'$.mode')='check'
      AND json_extract(draft,'$.ovitrapId')=? AND json_type(draft,'$.catalog')='object'`,
      [ovitrapId],
    ),
  );
  const [snapshot] = draft
    ? [draft]
    : await turn.write(() =>
        db.query(
          "SELECT json_extract(value,'$.catalog.earlyReasons') AS reasons FROM kv WHERE key='ovitrap_snapshots'",
        ),
      );
  const reasons = snapshot?.reasons;
  return typeof reasons === "string" ? readItemList(JSON.parse(reasons)) : [];
}

/** This courier's open `check` tasks of the point, as downloaded. */
async function readOpenChecks(
  db: SqlExecutor,
  turn: LifecycleSourceTurn,
  pointId: string,
): Promise<AssignedTask[]> {
  const rows = await turn.write(() =>
    db.query(
      `SELECT payload FROM day_assignment WHERE removed=0
      AND json_extract(payload,'$.point_id')=? AND json_extract(payload,'$.courier')=?
      AND json_extract(payload,'$.action')='check' AND json_type(payload,'$.isCompleted')='false'`,
      [pointId, turn.handle.owner.userId],
    ),
  );
  return rows.map((row) => JSON.parse(readText(row, "payload")) as AssignedTask);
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
  const tasks = await readOpenChecks(db, turn, source.point.id);
  const today = captureLocalDate(now.toISOString(), source.organization.timezone);
  if (today === null) return null;
  if (tasks.some((task) => isWithinTaskWeek(task.date, today, source.organization.epi_week)))
    return null;
  const future = tasks
    .filter((task) => task.date > today)
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  if (!future) return null;
  return {
    taskId: future.id,
    dueDate: future.date,
    reasons: await readEarlyReasons(db, turn, resource.id),
  };
}
