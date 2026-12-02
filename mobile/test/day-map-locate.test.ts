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
