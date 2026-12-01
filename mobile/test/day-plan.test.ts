import assert from "node:assert/strict";
import { test } from "node:test";
import { buildDay } from "../src/features/day/domain.ts";
import { planDay } from "../src/features/day/day-plan.ts";
import { timingMessage } from "../src/features/day/task-timing.ts";
import type { AssignedTask, LocalWork } from "../src/features/day/types.ts";
import { createTranslate } from "../src/i18n/translate.ts";
import { taskTiming } from "../src/features/day/task-timing.ts";

const TASK: AssignedTask = {
  id: "today",
  point_id: "point",
  point_code: "OV-1",
  courier: "courier",
  action: "check",
  date: "2026-11-30",
  risk: "normal",
  version: "1",
  quadrant_id: "quadrant",
  history: [],
};
function plan(
  now: string,
  dates = ["2026-11-30"],
  options: { epiWeek?: string; complete?: boolean } = {},
) {
  const { epiWeek = "iso", complete = false } = options;
  const clock = new Date(now);
  const tasks = buildDay({
    tasks: dates.map((date, index) => ({
      task: { ...TASK, id: String(index), date },
      isKept: false,
      serverCompletion: complete,
    })),
    work: [],
    location: { kind: "unavailable" },
    now: clock,
    epiWeek,
  }).tasks;
  return planDay(tasks, { now: clock, timeZone: "America/Merida", epiWeek });
}
function firstTask(result: ReturnType<typeof plan>) {
  const row = result.tasks[0];
  assert.ok(row);
  return row;
}
void test("day plan offers today and this week's overdue tasks, while next prefers today", () => {
  const result = plan("2026-12-01T11:00:00Z", [
    "2026-12-02",
    "2026-11-30",
    "2026-12-01",
    "2026-11-29",
  ]);
  assert.deepEqual(
    result.offeredTasks.map(({ task }) => task.date),
    ["2026-11-30", "2026-12-01"],
  );
  assert.equal(result.nextTask?.task.date, "2026-12-01");
  const future = result.tasks.find(({ task }) => task.date === "2026-12-02");
  assert.ok(future);
  const message = timingMessage(future, "es-MX");
  assert.ok(message);
  assert.equal(
    createTranslate("es-MX")(message.key, message.params),
    "Programado para el miércoles",
  );
  // Nothing due today: the hero falls back to the oldest startable overdue task (#428).
  assert.equal(
    plan("2026-12-01T11:00:00Z", ["2026-11-30", "2026-12-02"]).nextTask?.task.date,
    "2026-11-30",
  );
  assert.equal(plan("2026-12-01T11:00:00Z", ["2026-12-02"]).nextTask, undefined);
});
void test("counter uses elapsed hours from organization midnight, then whole days in both locales", () => {
  for (const [now, es, en] of [
    ["2026-11-30T06:30:00Z", null, null],
    ["2026-11-30T11:00:00Z", "Atrasada 5 h", "Overdue 5 h"],
    ["2026-12-01T06:00:00Z", "Atrasada 1 día", "Overdue 1 day"],
    ["2026-12-02T07:00:00Z", "Atrasada 2 días", "Overdue 2 days"],
  ] as const) {
    const row = firstTask(plan(now));
    for (const [locale, expected] of [
      ["es-MX", es],
      ["en", en],
    ] as const) {
      const message = timingMessage(row, locale);
      assert.equal(message ? createTranslate(locale)(message.key, message.params) : null, expected);
    }
  }
  assert.equal(timingMessage(firstTask(plan("2026-11-30T06:00:00Z")), "en"), null);
  assert.equal(
    timingMessage(firstTask(plan("2026-12-02T07:00:00Z", undefined, { complete: true })), "en"),
    null,
  );
});

void test("a nonrejected weekly capture stops offering and lateness without completing the task", () => {
  const capture: LocalWork = {
    eventId: "capture",
    origin: "capture",
    pointId: TASK.point_id,
    captureDate: "2026-12-01",
    action: "check",
    taskId: null,
    ovitrapId: null,
    status: "pending",
  };
  const now = new Date("2026-12-02T07:00:00Z");
  for (const [statuses, captureDate, canStart] of [
    [["pending"], "2026-12-01", false],
    [["sending"], "2026-12-01", false],
    [["error"], "2026-12-01", false],
    [["sent"], "2026-12-01", false],
    [["in_review"], "2026-12-01", false],
    [["rejected"], "2026-12-01", true],
    [["draft"], "2026-12-01", true],
    [["sent", "rejected"], "2026-12-01", true],
    [["pending", "rejected"], "2026-12-01", false],
    [["pending"], "2026-11-29", true],
  ] as const) {
    const day = buildDay({
      tasks: [{ task: TASK, isKept: false, serverCompletion: false }],
      work: statuses.map((status) => ({ ...capture, status, captureDate })),
      location: { kind: "unavailable" },
      now,
      epiWeek: "iso",
    });
    const result = planDay(day.tasks, { now, timeZone: "America/Merida", epiWeek: "iso" });
    const row = firstTask(result);
    assert.equal(row.completion, "pending");
    assert.equal(day.completed, 0);
    assert.equal(row.timing.canStart, canStart, String(statuses));
    assert.equal(result.offeredTasks.length, Number(canStart));
    assert.equal(timingMessage(row, "en") === null, !canStart);
  }
});
void test("past weeks stop counting at local midnight under both epi-week conventions", () => {
  const iso = firstTask(plan("2026-12-07T06:00:00Z"));
  const mmwr = firstTask(plan("2026-12-06T06:00:00Z", undefined, { epiWeek: "mmwr" }));
  for (const row of [iso, mmwr]) {
    assert.equal(row.timing.kind, "missed");
    assert.equal(row.timing.canStart, false);
    const message = timingMessage(row, "es-MX");
    assert.ok(message);
    assert.equal(createTranslate("es-MX")(message.key, message.params), "Sin hacer");
  }
  assert.equal(plan("2026-12-07T05:59:59Z").offeredTasks.length, 1);
  assert.equal(plan("2026-12-06T05:59:59Z", undefined, { epiWeek: "mmwr" }).offeredTasks.length, 1);
});

void test("lateness uses the due day's offset across DST rather than the current or device offset", () => {
  const timing = taskTiming(
    { date: "2026-11-01" },
    {
      now: new Date("2026-11-02T05:00:00Z"),
      timeZone: "America/New_York",
      epiWeek: "mmwr",
    },
  );
  assert.equal(timing.hours, 25);
});
