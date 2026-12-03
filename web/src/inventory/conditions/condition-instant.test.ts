import { afterEach, expect, test } from "vitest";
import { conditionInstant } from "./condition-instant";

const ORIGINAL_TZ = process.env["TZ"];
afterEach(() => {
  process.env["TZ"] = ORIGINAL_TZ;
});

test("the organization's wall clock becomes a UTC instant", () => {
  expect(conditionInstant({ day: "2026-11-06", time: "08:15" }, "America/Merida")).toBe(
    "2026-11-06T14:15:00.000Z",
  );
  // Late evening in Mérida is already the next UTC day.
  expect(conditionInstant({ day: "2026-11-06", time: "23:30" }, "America/Merida")).toBe(
    "2026-11-07T05:30:00.000Z",
  );
});

test("daylight-saving edges are pinned in a zone that changes its clock", () => {
  const zone = "America/New_York";
  // Spring forward (2026-03-08, 02:00 EST -> 03:00 EDT).
  expect(conditionInstant({ day: "2026-03-08", time: "01:59" }, zone)).toBe(
    "2026-03-08T06:59:00.000Z",
  );
  expect(conditionInstant({ day: "2026-03-08", time: "02:30" }, zone)).toBe(
    "2026-03-08T06:30:00.000Z",
  );
  expect(conditionInstant({ day: "2026-03-08", time: "03:00" }, zone)).toBe(
    "2026-03-08T07:00:00.000Z",
  );
  // Fall back (2026-11-01, 02:00 EDT -> 01:00 EST): 01:30 happens twice; the first one is used.
  expect(conditionInstant({ day: "2026-11-01", time: "01:30" }, zone)).toBe(
    "2026-11-01T05:30:00.000Z",
  );
  expect(conditionInstant({ day: "2026-11-01", time: "02:00" }, zone)).toBe(
    "2026-11-01T07:00:00.000Z",
  );
});

test("the browser's zone never changes the instant or the default day", () => {
  // 03:00 UTC on Nov 7 is still Nov 6 in Mérida (21:00), but already noon Nov 7 in Tokyo.
  const now = new Date("2026-11-07T03:00:00Z");
  for (const browserZone of ["UTC", "Asia/Tokyo", "Pacific/Kiritimati", "America/Los_Angeles"]) {
    process.env["TZ"] = browserZone;
    // The zone switch really took effect in this process (Tokyo is UTC+9, no daylight time).
    if (browserZone === "Asia/Tokyo") expect(now.getTimezoneOffset()).toBe(-540);
    expect(conditionInstant({ day: "", time: "20:00" }, "America/Merida", now)).toBe(
      "2026-11-07T02:00:00.000Z",
    );
    expect(conditionInstant({ day: "2026-11-06", time: "08:15" }, "America/Merida", now)).toBe(
      "2026-11-06T14:15:00.000Z",
    );
  }
});

test("an incomplete or impossible time is refused instead of guessed", () => {
  expect(conditionInstant({ day: "2026-11-06", time: "" }, "America/Merida")).toBeNull();
  expect(conditionInstant({ day: "2026-11-06", time: "24:00" }, "America/Merida")).toBeNull();
  expect(conditionInstant({ day: "06/11/2026", time: "08:15" }, "America/Merida")).toBeNull();
});
