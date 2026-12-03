import { expect, test } from "vitest";
import { heatLevel, heatMax } from "./heat-levels";

test("heat levels are thirds of the highest average; a missing average is its own level", () => {
  const max = heatMax([null, 0, 3, 9]);
  expect(max).toBe(9);
  expect([null, 0, 3, 3.1, 6, 9].map((value) => heatLevel(value, max))).toEqual([
    "unavailable",
    "low",
    "low",
    "medium",
    "medium",
    "high",
  ]);
  expect(heatLevel(0, 0)).toBe("low");
});
