import { expect, test } from "vitest";
import { setupI18n } from "../i18n/setup-i18n";
import { taskLateness } from "./task-lateness";

test.each([
  [["2026-11-30", "2026-11-30T06:00:00Z", "iso"], null],
  [["2026-11-30", "2026-11-30T06:30:00Z", "iso"], null],
  [["2026-12-02", "2026-11-30T11:00:00Z", "iso"], null],
  [["2026-11-30", "2026-12-01T06:00:00Z", "iso"], { key: "field.day.overdueDaysOne", count: 1 }],
  [["2026-11-30", "2026-12-06T05:59:59Z", "mmwr"], { key: "field.day.overdueDays", count: 5 }],
  [
    ["2026-11-30", "2026-12-06T06:00:00Z", "mmwr"],
    { key: "mobile.calendar.statusMissed", count: 0 },
  ],
  [["2026-11-30", "2026-12-06T06:00:00Z", "iso"], { key: "field.day.overdueDays", count: 6 }],
  [
    ["2026-11-30", "2026-12-07T06:00:00Z", "iso"],
    { key: "mobile.calendar.statusMissed", count: 0 },
  ],
] as const)(
  "%j respects the epi week and local midnight",
  ([date, instant, convention], expected) => {
    expect(
      taskLateness(
        { date, is_completed: false },
        { now: Date.parse(instant), timeZone: "America/Mexico_City", convention },
      ),
    ).toEqual(expected);
  },
);

test.each([
  ["es-MX", "2026-11-30T11:00:00Z", "Atrasada 5 h"],
  ["en", "2026-11-30T11:00:00Z", "Overdue 5 h"],
  ["es-MX", "2026-12-02T07:00:00Z", "Atrasada 2 días"],
  ["en", "2026-12-02T07:00:00Z", "Overdue 2 days"],
] as const)("%s translates elapsed lateness at %s", async (locale, instant, expected) => {
  const i18n = await setupI18n(locale);
  const lateness = taskLateness(
    { date: "2026-11-30", is_completed: false },
    { now: Date.parse(instant), timeZone: "America/Mexico_City", convention: "iso" },
  );
  expect(lateness && i18n.t(lateness.key, { count: lateness.count })).toBe(expected);
});

test("elapsed hours use the due day's offset when daylight saving changes", () => {
  expect(
    taskLateness(
      { date: "2026-11-01", is_completed: false },
      { now: Date.parse("2026-11-01T09:00:00Z"), timeZone: "America/New_York", convention: "mmwr" },
    ),
  ).toEqual({ key: "field.day.overdueHours", count: 5 });
});
