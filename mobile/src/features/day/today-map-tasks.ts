import type { DayTask } from "./domain.ts";
import { isWithinTaskWeek } from "./epi-week.ts";

/** Weekly assignments remain today's work through their epi week; future tasks never frame P10. */
export function todayMapTasks(input: {
  readonly tasks: readonly DayTask[];
  readonly today: string | null;
  readonly epiWeek: string | null;
}): readonly DayTask[] {
  return input.tasks.filter(
    (row) =>
      row.currentDate !== null &&
      isWithinTaskWeek(row.currentDate ?? row.task.date, input.today, input.epiWeek),
  );
}
