import { afterEach, beforeEach, vi } from "vitest";

/** Pin authored November dates without faking the timers used by UI observers. */
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-09T12:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
});
