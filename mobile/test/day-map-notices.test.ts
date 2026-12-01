import assert from "node:assert/strict";
import { test } from "node:test";
import { isOutsideMapZones } from "../src/maps/map-contains-point.ts";
import { passiveMapLocationNotice } from "../src/features/day/day-map-location.ts";
import type { MapZone } from "../src/maps/map-types.ts";

void test("outside-quadrant notice uses actual downloaded rings and stays unknown without geometry", () => {
  const zones: MapZone[] = [
    {
      id: "q",
      label: "Q",
      tone: "info",
      patternIndex: 0,
      ring: [
        [0, 0],
        [2, 0],
        [2, 2],
        [0, 2],
        [0, 0],
      ],
    },
  ];
  assert.equal(isOutsideMapZones([1, 1], zones), false);
  assert.equal(isOutsideMapZones([3, 1], zones), true);
  assert.equal(isOutsideMapZones([3, 1], []), false);
});

void test("weak GPS is shown without a locate tap using the downloaded accuracy rule", () => {
  const now = new Date("2026-11-30T12:00:00Z");
  const fix = { lat: 21, lng: -89, accuracy_m: 80, fixedAt: now.getTime() };
  assert.equal(
    passiveMapLocationNotice({ state: { kind: "granted", fix }, now, maxAccuracyM: 20 })?.key,
    "mobile.day.locationWeak",
  );
  assert.equal(
    passiveMapLocationNotice({ state: { kind: "granted", fix }, now, maxAccuracyM: null }),
    null,
  );
  assert.equal(
    passiveMapLocationNotice({
      state: { kind: "granted", fix: { ...fix, accuracy_m: 10 } },
      now,
      maxAccuracyM: 20,
    }),
    null,
  );
});
