import assert from "node:assert/strict";
import { test } from "node:test";
import { darkTheme, lightTheme } from "@wolbachia/tokens";
import { messages } from "@wolbachia/i18n";
import { todayMapTasks } from "../src/features/day/today-map-tasks.ts";
import type { DayTask } from "../src/features/day/domain.ts";
import {
  MAP_ACTIONS,
  MAP_STATUSES,
  mapStatusForDelivery,
} from "../src/maps/task-map-presentation.ts";

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((offset) => {
    const channel = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const [red = 0, green = 0, blue = 0] = channels;
  return red * 0.2126 + green * 0.7152 + blue * 0.0722;
}

void test("day-map delivery states distinguish local work, receipts and review without claiming acceptance", () => {
  const states = [
    "draft",
    "pending",
    "sending",
    "error",
    "sent",
    "reviewed",
    "in_review",
    "observed",
    "rejected",
    "voided",
    "unrecognized",
  ];
  assert.deepEqual(states.map(mapStatusForDelivery), [
    "inProgress",
    "done",
    "done",
    "done",
    "sent",
    "sent",
    "inReview",
    "inReview",
    "rejected",
    "pending",
    "unknown",
  ]);
});

void test("all task actions have distinct glyphs; remove means retiring the trap, not collecting its paddle", () => {
  assert.deepEqual(Object.keys(MAP_ACTIONS).sort(), [
    "check",
    "place",
    "release",
    "relocate",
    "remove",
    "replace",
  ]);
  assert.equal(new Set(Object.values(MAP_ACTIONS).map((action) => action.icon)).size, 6);
  const statusGlyphs = new Set(Object.values(MAP_STATUSES).map((status) => status.icon));
  assert.equal(statusGlyphs.size, Object.keys(MAP_STATUSES).length);
  for (const action of Object.values(MAP_ACTIONS)) assert.ok(!statusGlyphs.has(action.icon));
  assert.notEqual(MAP_ACTIONS.release.icon, "cloudUp");
  assert.equal(messages["es-MX"][MAP_ACTIONS.remove.key], "Retirar");
  for (const locale of ["es-MX", "en"] as const)
    for (const action of Object.values(MAP_ACTIONS)) assert.ok(messages[locale][action.key]);
});

void test("each map status has words and a glyph with at least 4.5:1 contrast in both themes", () => {
  for (const state of Object.values(MAP_STATUSES)) {
    assert.ok(state.icon);
    for (const locale of ["es-MX", "en"] as const) assert.ok(messages[locale][state.key]);
    for (const theme of [lightTheme, darkTheme]) {
      const colors = theme.color.status[state.tone];
      const values = [luminance(colors.fg), luminance(colors.bg)].sort((a, b) => b - a);
      const [bright = 0, dark = 0] = values;
      assert.ok((bright + 0.05) / (dark + 0.05) >= 4.5, state.key);
    }
  }
});

void test("P10 includes this week's due work and excludes future tasks from the camera and empty-day count", () => {
  const tasks = ["2026-11-23", "2026-11-26", "2026-11-30"].map(
    (date) => ({ task: { date } }) as DayTask,
  );
  const today = "2026-11-25";
  assert.deepEqual(todayMapTasks({ tasks, today, epiWeek: "iso" }), [tasks[0]]);
  assert.deepEqual(todayMapTasks({ tasks: tasks.slice(1), today, epiWeek: "iso" }), []);
  assert.deepEqual(todayMapTasks({ tasks, today: null, epiWeek: "iso" }), []);
});
