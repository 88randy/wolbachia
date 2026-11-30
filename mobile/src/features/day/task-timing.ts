import type { Locale, MessageKey } from "@wolbachia/i18n";
import { organizationMidnight } from "./organization-midnight.ts";
import { captureLocalDate } from "./capture-local-date.ts";
import { epiWeekEnd } from "./epi-week.ts";

const HOUR_MS = 3_600_000;
const DAY_HOURS = 24;
export interface TaskTiming {
  readonly kind: "current" | "future" | "missed" | "unavailable";
  readonly canStart: boolean;
  readonly hours: number | null;
}
export interface PlanClock {
  readonly now: Date;
  readonly timeZone: string;
  readonly epiWeek: string | null;
}

/** Elapsed time starts at 00:00 of the due date in the organization's zone, never device midnight. */
export function taskTiming(
  task: { readonly date: string; readonly isCompleted?: boolean },
  clock: PlanClock,
): TaskTiming {
  const today = captureLocalDate(clock.now.toISOString(), clock.timeZone);
  if (today === null) return { kind: "unavailable", canStart: false, hours: null };
  if (task.date > today) return { kind: "future", canStart: false, hours: null };
  if (today > epiWeekEnd(task.date, clock.epiWeek))
    return { kind: "missed", canStart: false, hours: null };
  const dueStart = organizationMidnight(task.date, clock.timeZone);
  const elapsed = clock.now.getTime() - dueStart;
  return {
    kind: "current",
    canStart: !task.isCompleted,
    hours: task.isCompleted || elapsed < HOUR_MS ? null : Math.floor(elapsed / HOUR_MS),
  };
}

/** Weekday dates are calendar values; UTC prevents the device zone from changing their weekday. */
export function scheduledWeekday(date: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, { weekday: "long", timeZone: "UTC" }).format(
    new Date(`${date}T12:00:00Z`),
  );
}

/** One presentation shared by route and P10; completed assignments never show a lateness notice. */
export function timingMessage(
  row: {
    readonly completion: string;
    readonly task: { readonly date: string };
    readonly currentDate?: string | null;
    readonly timing?: TaskTiming;
  },
  locale: Locale,
): {
  readonly key: MessageKey;
  readonly params?: Readonly<Record<string, string | number>>;
} | null {
  if (row.completion === "complete" || !row.timing) return null;
  if (row.timing.kind === "future")
    return {
      key: "field.day.scheduledFor",
      params: { day: scheduledWeekday(row.currentDate ?? row.task.date, locale) },
    };
  if (row.timing.kind === "missed") return { key: "mobile.calendar.statusMissed" };
  if (row.completion !== "pending") return null;
  const hours = row.timing.hours;
  if (hours === null) return null;
  return {
    key: hours < DAY_HOURS ? "field.day.overdueHours" : "field.day.overdueDays",
    params: { count: hours < DAY_HOURS ? hours : Math.floor(hours / DAY_HOURS) },
  };
}
