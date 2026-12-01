import { expect, test } from "vitest";
import { pinToday } from "../test/pin-today";
import { currentW53Week, readW53Filters, w53Search } from "./w53-state";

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
