import type { MessageKey } from "@wolbachia/i18n";
import { todayIn, zonedDayStart } from "../format/time-zone";
import { weekStartOf } from "./week-dates";

const HOUR_MS = 3_600_000;
const HOURS_PER_DAY = 24;

export interface TaskClock {
  now: number;
  timeZone: string;
  convention: string;
}

/** Elapsed hours from 00:00 on the due day in the organization's zone; days are full 24 h. */
export function taskLateness(
  task: { date: string; is_completed: boolean },
  clock: TaskClock,
): { key: MessageKey; count: number } | null {
  if (task.is_completed) return null;
  const today = todayIn(clock.timeZone, new Date(clock.now));
  if (task.date > today) return null;
  if (task.date < weekStartOf(today, clock.convention)) {
    return { key: "mobile.calendar.statusMissed", count: 0 };
  }
  const midnight = zonedDayStart(task.date, clock.timeZone);
  if (midnight === null) return null;
  const elapsed = clock.now - Date.parse(midnight);
  if (elapsed < HOUR_MS) return null;
  const hours = Math.floor(elapsed / HOUR_MS);
  if (hours < HOURS_PER_DAY) return { key: "field.day.overdueHours", count: hours };
  const count = Math.floor(hours / HOURS_PER_DAY);
  return {
    key: count === 1 ? "field.day.overdueDaysOne" : "field.day.overdueDays",
    count,
  };
}
