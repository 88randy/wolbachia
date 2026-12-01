import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { locateDay } from "../src/features/day/locate-day.ts";
import { locationMessage } from "../src/features/day/location-presentation.ts";
import { passiveMapLocationNotice } from "../src/features/day/day-map-location.ts";
import type { LocationState } from "../src/features/day/location.ts";

function locateHookHarness() {
  const values: unknown[] = [];
  let cursor = 0;
  const effects: (() => void)[] = [];
  const exports: Record<string, unknown> = {};
  const compiled = ts.transpileModule(
    readFileSync(new URL("../src/features/day/use-locate-day.ts", import.meta.url), "utf8"),
    {
      compilerOptions: { module: ts.ModuleKind.CommonJS },
    },
  ).outputText;
  runInNewContext(compiled, {
    exports,
    require: (name: string) => {
      if (name === "react")
        return {
          useState: (initial: unknown) => {
            const index = cursor++;
            if (!(index in values)) values[index] = initial;
            return [
              values[index],
              (next: unknown) => {
                values[index] = next;
              },
            ];
          },
          useEffect: (effect: () => void) => effects.push(effect),
        };
      return {
        locateDay,
        locationMessage,
        passiveMapLocationNotice,
        requestLocationPermission: () => Promise.resolve(true),
      };
    },
  });
  const hook =
    exports.useLocateDay as typeof import("../src/features/day/use-locate-day.ts").useLocateDay;
  return (location: LocationState) => {
    cursor = 0;
    effects.length = 0;
    const result = hook({
      location,
      now: new Date(0),
      state: null,
      retryLocation: () => undefined,
    } as Parameters<typeof hook>[0]);
    effects.forEach((effect) => {
      effect();
    });
    return result;
  };
}

void test("a successful center clears the prior no-fix notice, including the next shared fix", async () => {
  const draw = locateHookHarness();
  const noFix: LocationState = { kind: "noFix" };
  const granted: LocationState = {
    kind: "granted",
    fix: { lat: 21, lng: -89.6, accuracy_m: 7, fixedAt: 0 },
  };
  draw(noFix).onLocate();
  await Promise.resolve();
  assert.ok(draw(noFix).notice);
  draw(granted);
  const centered = draw(granted);
  assert.deepEqual(Array.from(centered.center ?? []), [-89.6, 21]);
  assert.equal(centered.notice, null);
  centered.onLocate();
  await Promise.resolve();
  assert.equal(draw(granted).notice, null);
});

void test("locate waits for the existing permission flow before retrying or centering", async () => {
  let allow: (isGranted: boolean) => void = () => undefined;
  const permission = new Promise<boolean>((resolve) => {
    allow = resolve;
  });
  const centers: unknown[] = [];
  const notices: string[] = [];
  let retries = 0;
  const pending = locateDay({
    requestPermission: () => permission,
    location: { kind: "granted", fix: { lat: 21, lng: -89.6, accuracy_m: 7, fixedAt: 0 } },
    retryLocation: () => {
      retries += 1;
    },
    onCenter: (center) => centers.push(center),
    onNotice: (kind) => notices.push(kind),
  });
  assert.deepEqual(centers, []);
  allow(true);
  await pending;
  assert.deepEqual(centers, [[-89.6, 21]]);
  assert.equal(retries, 1);
  assert.deepEqual(notices, ["granted"]);
});

void test("denied permission never centers; no fix remains a nonblocking notice and retry", async () => {
  for (const granted of [false, true]) {
    let retries = 0;
    const notices: LocationState["kind"][] = [];
    await locateDay({
      requestPermission: () => Promise.resolve(granted),
      location: { kind: "noFix" },
      retryLocation: () => {
        retries += 1;
      },
      onCenter: () => assert.fail("No invented position"),
      onNotice: (kind) => notices.push(kind),
    });
    assert.equal(retries, Number(granted));
    assert.deepEqual(notices, [granted ? "noFix" : "denied"]);
  }
});

void test("granting previously denied permission waits for the next shared fix instead of retaining denial", async () => {
  const notices: string[] = [];
  let isRetryRequested = false;
  await locateDay({
    requestPermission: () => Promise.resolve(true),
    location: { kind: "denied" },
    retryLocation: () => {
      isRetryRequested = true;
    },
    onCenter: () => assert.fail("A previously denied source has no fix yet"),
    onNotice: (kind) => notices.push(kind),
  });
  assert.equal(isRetryRequested, true);
  assert.deepEqual(notices, ["searching"]);
});
