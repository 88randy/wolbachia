import { expect, test } from "vitest";
import { planningWeek, weekNumberOf } from "./week-dates";

test("week labels use the organization's MMWR year boundary", () => {
  expect(weekNumberOf("2021-01-03", "mmwr")).toBe(1);
  expect(weekNumberOf("2021-01-03", "iso")).toBe(53);
  expect(planningWeek("2026-02-31", "2026-11-09", "mmwr")).toBe("2026-11-08");
});
