import assert from "node:assert/strict";
import { test } from "node:test";
import { locateDay } from "../src/features/day/locate-day.ts";
import type { LocationState } from "../src/features/day/location.ts";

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
