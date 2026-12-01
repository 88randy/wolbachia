import { buildDay } from "../day/domain.ts";
import { planDay } from "../day/day-plan.ts";
import type { PlanClock } from "../day/task-timing.ts";

type DayInput = Parameters<typeof buildDay>[0];

/**
 * What the courier still owes at close: the same startable tasks Mi ruta offers (due today or
 * overdue this week, no capture yet), so a future task or one already in review never shows up.
 */
export function closePendingPoints(
  input: Omit<DayInput, "location" | "now" | "epiWeek">,
  clock: PlanClock,
) {
  const day = buildDay({
    ...input,
    location: { kind: "unavailable" },
    now: clock.now,
    epiWeek: clock.epiWeek,
  });
  return planDay(day.tasks, clock).offeredTasks.map(({ task }) => ({
    taskId: task.id,
    pointCode: task.point_code,
  }));
}
