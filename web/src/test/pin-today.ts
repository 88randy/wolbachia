import { afterAll, beforeAll, vi } from "vitest";

/**
 * Date pickers open on the current month, so tests that pick fixed days must not depend on the
 * real date. Freezes only `Date` for the calling test file; timers keep running.
 */
export function pinToday(iso = "2026-11-09T12:00:00Z"): void {
  beforeAll(() => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(iso) });
  });
  afterAll(() => {
    vi.useRealTimers();
  });
}
