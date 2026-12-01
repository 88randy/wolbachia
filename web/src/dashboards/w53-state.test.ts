import { expect, test } from "vitest";
import { pinToday } from "../test/pin-today";
import { currentW53Week, readW53Filters, w53Search } from "./w53-state";
import { epiWeekRange } from "./epi-week";

pinToday("2026-01-04T00:30:00Z");

test("the default week follows the organization day and its MMWR or ISO boundary", () => {
  expect(currentW53Week("America/Mexico_City", "mmwr")).toBe("2025-W53");
  expect(currentW53Week("UTC", "mmwr")).toBe("2026-W01");
  expect(currentW53Week("America/Mexico_City", "iso")).toBe("2026-W01");
});

test("unsupported period filters and invalid week/page syntax do not change the explicit cohort", () => {
  const filters = readW53Filters(
    { week: "2026-W99", page: "-2", period: "26w", center: "center", quadrant: "quadrant" },
    "2026-W01",
  );
  expect(w53Search(filters)).toEqual({ week: "2026-W01", center: "center", quadrant: "quadrant" });
});

const STEPPER_WEEKS = [
  ["2025-W53", "mmwr", "2025-12-28", "2026-01-03", "2025-W52", "2026-W01"],
  ["2026-W01", "iso", "2025-12-29", "2026-01-04", "2025-W52", "2026-W02"],
  ["2026-W45", "mmwr", "2026-11-08", "2026-11-14", "2026-W44", "2026-W46"],
  ["2025-W53", "iso", "2025-12-28", "2026-01-03", "2025-W52", "2026-W01"],
] as const;

test.each(
  STEPPER_WEEKS.map(([label, convention, ...expected]) => ({ label, convention, expected })),
)(
  "week stepper resolves $label in $convention with calendar bounds and adjacent year labels",
  ({ label, convention, expected: [start, end, previous, next] }) => {
    const range = epiWeekRange(label, convention);
    expect(range?.start.toISOString().slice(0, 10)).toBe(start);
    expect(range?.end.toISOString().slice(0, 10)).toBe(end);
    expect(range?.previous).toBe(previous);
    expect(range?.next).toBe(next);
  },
);

test("an impossible retained label cannot create a misleading week range", () => {
  expect(epiWeekRange("2026-W99", "mmwr")).toBeNull();
});
