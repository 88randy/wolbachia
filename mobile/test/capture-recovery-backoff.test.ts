import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CAPTURE_RECOVERY_MIN_INTERVAL_MS,
  DayBundleService,
} from "../src/features/day/bundle-service.ts";
import { DayStore } from "../src/features/day/store.ts";
import { warnCaptureRecovery } from "../src/features/ovitrap-check/assignment-diagnostics.ts";
import { createStores, FIXED_NOW } from "./support/factories.ts";

async function recoverer() {
  const stores = await createStores();
  let now = FIXED_NOW.getTime();
  let requests = 0;
  const service = new DayBundleService({
    store: new DayStore(stores.db),
    now: () => new Date(now),
    transport: () => {
      requests += 1;
      return Promise.reject(new TypeError("Network request failed"));
    },
    getCaptureIdentity: () => null,
  });
  return {
    service,
    requests: () => requests,
    advance: (ms: number) => {
      now += ms;
    },
  };
}

void test("capture recovery: repeated screen opens inside the interval request one bootstrap", async () => {
  const fixture = await recoverer();
  await assert.rejects(fixture.service.recoverCaptureContext());
  await fixture.service.recoverCaptureContext();
  fixture.advance(CAPTURE_RECOVERY_MIN_INTERVAL_MS - 1);
  await fixture.service.recoverCaptureContext();
  assert.equal(fixture.requests(), 1);
  fixture.advance(1);
  await assert.rejects(fixture.service.recoverCaptureContext());
  assert.equal(fixture.requests(), 2);
});

void test("capture recovery: only non-network failures reach the diagnostic log", () => {
  const original = console.warn;
  const warnings: string[] = [];
  console.warn = (line: string) => void warnings.push(line);
  try {
    warnCaptureRecovery(new TypeError("Network request failed"));
    warnCaptureRecovery(new RangeError("private detail"));
  } finally {
    console.warn = original;
  }
  assert.deepEqual(warnings, ["[capture-recovery] failed error=RangeError"]);
});
