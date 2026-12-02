import assert from "node:assert/strict";
import { test } from "node:test";
import { locateDay } from "../src/features/day/locate-day.ts";
import type { LocateNotice } from "../src/features/day/locate-day.ts";

const FIX = { lat: 21, lng: -89.6 };

/** Runs one locate tap against fakes of the permission flow and of the captures' GPS reader. */
async function tap({
  permission = Promise.resolve(true),
  fix = Promise.resolve<typeof FIX | null>(FIX),
}: {
  permission?: Promise<boolean>;
  fix?: Promise<typeof FIX | null>;
} = {}) {
  const log: unknown[] = [];
  await locateDay({
    requestPermission: () => permission,
    locate: () => {
      log.push("locate");
      return fix;
    },
    onCenter: (center) => log.push({ center: [...center] }),
    onNotice: (kind: LocateNotice | null) => log.push({ notice: kind }),
  });
  return log;
}

void test("locate reads a current fix like the captures and centers on it, whatever the shift state", async () => {
  assert.deepEqual(await tap(), [
    { notice: "searching" },
    "locate",
    { notice: null },
    { center: [-89.6, 21] },
  ]);
});

void test("without a fix locate explains itself instead of doing nothing, and never invents a position", async () => {
  assert.deepEqual(await tap({ fix: Promise.resolve(null) }), [
    { notice: "searching" },
    "locate",
    { notice: "noFix" },
  ]);
});

void test("denied permission never asks the GPS", async () => {
  assert.deepEqual(await tap({ permission: Promise.resolve(false) }), [{ notice: "denied" }]);
});

void test("locate waits for the existing permission flow before reading the GPS", async () => {
  let allow: (isGranted: boolean) => void = () => undefined;
  const permission = new Promise<boolean>((resolve) => {
    allow = resolve;
  });
  const pending = tap({ permission });
  await Promise.resolve();
  allow(true);
  const log = await pending;
  assert.equal(log[1], "locate");
});

void test("locate reads the ungated source: the shift-gated one never answers on a closed shift (#436)", async () => {
  const { DayService } = await import("../src/features/day/service.ts");
  const { ShiftLocationSource } = await import("../src/features/shift-close/location.ts");
  const { ForegroundLifecycleGps } =
    await import("../src/features/ovitrap-lifecycle/foreground-gps.ts");
  const now = new Date("2026-12-01T18:00:00Z");
  const phone = {
    start: (publish: (state: unknown) => void) => {
      publish({ kind: "granted", fix: { ...FIX, accuracy_m: 5, fixedAt: now.getTime() } });
      return Promise.resolve(() => undefined);
    },
  };
  const closedShift = new ShiftLocationSource(phone as never, () => Promise.resolve(false));
  const day = new DayService({ location: closedShift, locateSource: phone } as never);
  const read = (source: unknown) =>
    new ForegroundLifecycleGps({
      source: source as never,
      now: () => now,
      activity: { isActive: () => true, subscribe: () => () => undefined },
      // The 10 s technical wait ends at once here.
      schedule: (callback) => {
        queueMicrotask(callback);
        return () => undefined;
      },
    }).locate();
  assert.equal(await read(day.location), null);
  assert.deepEqual(await read(day.locateSource), { ...FIX, accuracy_m: 5 });
});
