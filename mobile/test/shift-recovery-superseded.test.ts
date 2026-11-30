import assert from "node:assert/strict";
import { test } from "node:test";
import { ShiftOpenService } from "../src/features/shift-open/service.ts";
import { ShiftOpenStore } from "../src/features/shift-open/store.ts";
import { homeNext } from "../src/features/shift-open/home-next.ts";
import { DayStore } from "../src/features/day/store.ts";
import { SyncEngine } from "../src/sync/sync-engine.ts";
import { createStores, FIXED_NOW, FIXED_DEVICE_ID, makeEnvelope } from "./support/factories.ts";
import { answer, scriptedTransport } from "./support/scripted-transport.ts";
import { projectionBundle, PROJECTION_IDENTITY } from "./support/lifecycle-projection-fixtures.ts";
import { RECEIPT_PROFILE } from "./support/m-05-fixtures.ts";

const SERVER_SHIFT = {
  shift_id: "33333333-3333-4333-8333-333333333333",
  code: "JOR-0003",
  motorcycle_code: "M-03",
  opened_at_device: "2026-01-14T12:00:00Z",
  current_start_km: 12000,
};
async function harness() {
  const stores = await createStores();
  await stores.kv.set("session_profile", JSON.stringify(RECEIPT_PROFILE));
  const day = new DayStore(stores.db);
  const project = async (snapshot: unknown) =>
    day.replace(
      { ...projectionBundle(), open_shift: snapshot },
      FIXED_NOW,
      await day.captureTransport(PROJECTION_IDENTITY, () => true),
    );
  await project(null);
  const store = new ShiftOpenStore(stores.db);
  await store.saveCatalog({
    version: "v1",
    items: [
      {
        code: "brakes",
        label_es: "Frenos",
        label_en: "Brakes",
        is_other: false,
        requires_photo: false,
      },
    ],
  });
  const engine = new SyncEngine({
    pass: {
      ...stores,
      deviceId: FIXED_DEVICE_ID,
      now: () => FIXED_NOW,
      transport: scriptedTransport([answer([])]).transport,
    },
    hasSession: () => false,
    hasPendingFinalUpload: () => Promise.resolve(false),
    hasServer: () => true,
    random: () => 0,
    schedule: () => () => undefined,
    report: () => undefined,
  });
  let sequence = 0;
  const service = new ShiftOpenService({
    store,
    engine,
    now: () => FIXED_NOW,
    uuid: () => `11111111-1111-4111-8111-${String(++sequence).padStart(12, "0")}`,
    maps: { prepare: () => Promise.reject(new Error("Unused map")) },
    photos: { capture: () => Promise.resolve({ status: "unavailable" }) },
  });
  await service.start();
  await service.update({ motorcycle_code: "M-03" });
  await service.update({ checks: [{ item: "brakes", result: "ok" }], odometer_km: "12480" });
  return { ...stores, project, store, service };
}

void test("Home offers recovery when another device opened a different shift", async () => {
  const local = await harness();
  const opened = await local.service.open();
  assert.ok(opened.opening);
  await local.outbox.claimPending(10);
  await local.outbox.settle([{ id: opened.opening.envelope.id, action: "accept" }]);
  await local.project(SERVER_SHIFT);
  assert.equal(homeNext(await local.service.read()), "recover");
});

void test("an errored recovery close retries the same immutable close instead of opening again", async () => {
  const local = await harness();
  await local.project(SERVER_SHIFT);
  await local.service.updateRecovery({ shiftId: SERVER_SHIFT.shift_id, odometer: "12500" });
  await local.service.recover();
  const [close] = await local.outbox.claimPending(10);
  assert.ok(close);
  const unrelated = makeEnvelope();
  await local.outbox.enqueue(unrelated);
  await local.outbox.claimPending(10);
  await local.outbox.settle([
    { id: close.envelope.id, action: "failPermanent", lastError: "Invalid response" },
    { id: unrelated.id, action: "failPermanent", lastError: "Other error" },
  ]);
  assert.equal((await local.service.read()).gate, "recover");
  await local.service.updateRecovery({
    shiftId: SERVER_SHIFT.shift_id,
    odometer: "12900",
    note: "Later edit",
  });
  await local.db.runAtomically([
    {
      sql: "CREATE TRIGGER fail_boundary BEFORE UPDATE ON kv WHEN NEW.key='shift_recovery_boundary' BEGIN SELECT RAISE(ABORT,'Storage failed'); END",
    },
  ]);
  await assert.rejects(local.service.recover(), /could not be saved/);
  assert.equal((await local.outbox.countByStatus()).error, 2);
  await local.db.runAtomically([{ sql: "DROP TRIGGER fail_boundary" }]);
  await local.service.recover();
  const rows = await local.db.query(
    "SELECT id, local_status, shift_id, payload, device_time FROM outbox_event ORDER BY seq",
  );
  assert.equal(rows.length, 2);
  const [closeRow, unrelatedRow] = rows;
  assert.ok(closeRow && unrelatedRow);
  assert.equal(closeRow.id, close.envelope.id);
  assert.equal(closeRow.local_status, "pending");
  assert.equal(closeRow.shift_id, SERVER_SHIFT.shift_id);
  assert.deepEqual(JSON.parse(String(closeRow.payload)), close.envelope.payload);
  assert.equal(closeRow.device_time, close.envelope.device_time);
  assert.equal(unrelatedRow.id, unrelated.id);
  assert.equal(unrelatedRow.local_status, "error");
  const boundary = JSON.parse(String(await local.kv.get("shift_recovery_boundary"))) as {
    readonly closedAt: string;
  };
  assert.equal(boundary.closedAt, close.envelope.device_time);
  assert.equal((await local.service.read()).recoveryShift, null);
});
