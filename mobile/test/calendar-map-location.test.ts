import assert from "node:assert/strict";
import { test } from "node:test";
import { componentHarness } from "./support/m-09-render.ts";

void test("P33b distance reads only an already-permitted cached fix without starting GPS", async () => {
  let isGranted = false;
  let reads = 0;
  const effects: (() => void)[] = [];
  const { render } = componentHarness({
    locale: "en",
    scheme: "light",
    fontScale: 1,
    stubs: {
      react: {
        useMemo: (factory: () => unknown) => factory(),
        useState: (value: unknown) => [value, () => undefined],
        useSyncExternalStore: (_subscribe: unknown, snapshot: () => unknown) => snapshot(),
        useEffect: (effect: () => void) => effects.push(effect),
      },
      "expo-location": {
        getLastKnownPositionAsync: () => {
          reads++;
          return Promise.resolve(null);
        },
      },
      "use-location-granted.ts": { useLocationGranted: () => isGranted },
      "services-context.ts": {
        useServices: () => ({
          day: { location: {} },
          auth: {
            subscribe: () => () => undefined,
            getSnapshot: () => ({ phase: "unlocked" }),
          },
        }),
      },
      "use-day-location.ts": {
        useDayLocation: () =>
          assert.fail("Historical distance must not start the shared GPS source"),
      },
      "use-calendar.ts": {
        useCalendar: () => ({ view: { identityKey: "owner", timeZone: "UTC" } }),
      },
      "use-day-lines.ts": { useDayLines: () => [] },
      "calendar-map-points.ts": { isMapDayKept: () => true, calendarMapPoints: () => [] },
    },
  });
  const draw = () => {
    effects.length = 0;
    render(
      "mobile/src/features/calendar/use-calendar-map.ts",
      "useCalendarMap",
      "2026-11-30" as unknown as Record<string, unknown>,
    );
    for (const effect of effects) effect();
  };
  draw();
  await Promise.resolve();
  assert.equal(reads, 0);
  isGranted = true;
  draw();
  await Promise.resolve();
  assert.equal(reads, 1);
});
