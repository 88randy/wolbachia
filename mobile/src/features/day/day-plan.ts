import type { DayTask } from "./domain.ts";
import { captureLocalDate } from "./capture-local-date.ts";
import { taskTiming } from "./task-timing.ts";
import type { PlanClock, TaskTiming } from "./task-timing.ts";

function currentTiming(row: DayTask, clock: PlanClock): TaskTiming {
  if (row.currentDate === null) return { kind: "unavailable", canStart: false, hours: null };
  const timing = taskTiming(
    { date: row.currentDate ?? row.task.date, isCompleted: row.completion === "complete" },
    clock,
  );
  const hasCapture =
    row.delivery.hasPendingUpload ||
    (row.delivery.hasServerReceipt && !row.delivery.hasRejectedReceipt);
  return hasCapture ? { ...timing, canStart: false, hours: null } : timing;
}

/** Offering is separate from completion totals: closing a shift retains its existing contract. */
export function planDay(rows: readonly DayTask[], clock: PlanClock) {
  const today = captureLocalDate(clock.now.toISOString(), clock.timeZone);
  const tasks = rows.map((row) => {
    const timing = currentTiming(row, clock);
    return {
      ...row,
      timing: { ...timing, canStart: row.completion === "pending" && timing.canStart },
    };
  });
  const offeredTasks = tasks.filter((row) => row.timing.canStart);
  const dueOf = (row: (typeof tasks)[number]) => row.currentDate ?? row.task.date;
  // Today's task first; otherwise the oldest startable overdue one (route order breaks ties).
  const oldest = offeredTasks.reduce<(typeof tasks)[number] | undefined>(
    (best, row) => (best === undefined || dueOf(row) < dueOf(best) ? row : best),
    undefined,
  );
  return {
    tasks,
    offeredTasks,
    nextTask: offeredTasks.find((row) => dueOf(row) === today) ?? oldest,
  };
}
