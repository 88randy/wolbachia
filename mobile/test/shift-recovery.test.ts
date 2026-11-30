import assert from "node:assert/strict";
import { test } from "node:test";
import { ShiftOpenService } from "../src/features/shift-open/service.ts";
import { ShiftOpenStore } from "../src/features/shift-open/store.ts";
import { DayStore } from "../src/features/day/store.ts";
import { SyncEngine } from "../src/sync/sync-engine.ts";
import { createStores, FIXED_NOW, FIXED_DEVICE_ID, makeEnvelope } from "./support/factories.ts";
import { answer, scriptedTransport } from "./support/scripted-transport.ts";
import { projectionBundle, PROJECTION_IDENTITY } from "./support/lifecycle-projection-fixtures.ts";
import { RECEIPT_PROFILE } from "./support/m-05-fixtures.ts";
import { DraftBuffer } from "../src/features/shift-open/draft-buffer.ts";
import type { TestStores } from "./support/factories.ts";
import { KvStore } from "../src/db/kv-store.ts";
import { OutboxRepository, OutboxWriteError } from "../src/outbox/outbox-repository.ts";
import { openTestDatabase } from "./support/sqlite-executor.ts";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import { componentHarness } from "./support/m-09-render.ts";
import type { M04Model } from "../src/features/shift-open/use-m-04.ts";

const SERVER_SHIFT = {
  shift_id: "33333333-3333-4333-8333-333333333333",
  code: "JOR-0003",
  motorcycle_code: "M-03",
  opened_at_device: "2026-01-14T12:00:00Z",
  current_start_km: 12000,
};
let sequence = 0;
function holdRulesVersion(store: ShiftOpenStore) {
  let started: () => void = () => undefined,
    release: () => void = () => undefined;
  const reading = new Promise<void>((resolve) => {
    started = resolve;
  });
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  const original = store.rulesVersion.bind(store);
  store.rulesVersion = async () => {
    started();
    await held;
    return original();
  };
  return { reading, release };
}
function recoveryHook(service: ShiftOpenService, buffer: DraftBuffer): M04Model {
  const renderer = componentHarness({
    locale: "es-MX",
    scheme: "light",
    fontScale: 1.3,
    stubs: {
      react: {
        useCallback: (callback: unknown) => callback,
        useEffect: () => undefined,
        useRef: (current: unknown) => ({ current }),
        useState: (initial: unknown) => [initial, () => undefined],
      },
      "services-context.ts": { useServices: () => ({ shiftOpen: service }) },
      "draft-buffer.ts": {
        DraftBuffer: function () {
          return buffer;
        },
      },
    },
  });
  return renderer.invoke("mobile/src/features/shift-open/use-m-04.ts", "useM04", {}) as M04Model;
}
async function harness(existing?: TestStores, isRestored = false) {
  const stores = existing ?? (await createStores());
  await stores.kv.set("session_profile", JSON.stringify(RECEIPT_PROFILE));
  const day = new DayStore(stores.db);
  const project = async (snapshot: unknown) =>
    day.replace(
      { ...projectionBundle(), open_shift: snapshot },
      FIXED_NOW,
      await day.captureTransport(PROJECTION_IDENTITY, () => true),
    );
  if (!isRestored) await project(SERVER_SHIFT);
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
  let hasBootstrapFailure = false;
  const service = new ShiftOpenService({
    store,
    engine,
    now: () => FIXED_NOW,
    uuid: () => `11111111-1111-4111-8111-${String(++sequence).padStart(12, "0")}`,
    maps: { prepare: () => Promise.reject(new Error("Unused map")) },
    photos: { capture: () => Promise.resolve({ status: "unavailable" }) },
    refreshOpenShift: () =>
      hasBootstrapFailure
        ? Promise.reject(new Error("Bootstrap unavailable"))
        : project(SERVER_SHIFT),
  });
  if (!isRestored) {
    await service.start();
    await service.update({ motorcycle_code: "M-03" });
    await service.update({ checks: [{ item: "brakes", result: "ok" }], odometer_km: "12480" });
  }
  return {
    ...stores,
    day,
    project,
    store,
    service,
    failBootstrap: (shouldFail: boolean) => {
      hasBootstrapFailure = shouldFail;
    },
  };
}
void test("foreign open shift blocks opening until a durable ordinary server-id close, ordered before reopening", async () => {
  const local = await harness();
  assert.equal((await local.service.read()).gate, "recover");
  await assert.rejects(local.service.open(), /recover/);
  await local.service.updateRecovery({
    shiftId: SERVER_SHIFT.shift_id,
    odometer: "12479",
    note: "Phone was replaced",
  });
  await local.service.recover();
  await local.service.open();
  const events = await local.db.query(
    "SELECT type, shift_id, device_time, payload FROM outbox_event ORDER BY seq",
  );
  assert.equal(events.length, 2);
  const [close, opening] = events;
  assert.ok(close && opening);
  assert.equal(close.type, "shift.close");
  assert.equal(close.shift_id, SERVER_SHIFT.shift_id);
  assert.deepEqual(JSON.parse(String(close.payload)), {
    odometer_km: 12479,
    note: "Phone was replaced",
  });
  assert.equal(opening.type, "shift.open");
  assert.ok(Date.parse(String(close.device_time)) < Date.parse(String(opening.device_time)));
});
void test("an open shift downloaded during opening capture rolls back the local opening", async () => {
  const local = await harness();
  await local.project(null);
  const { reading, release } = holdRulesVersion(local.store);
  const result = assert.rejects(local.service.open(), /could not be saved/);
  await reading;
  await local.project(SERVER_SHIFT);
  release();
  await result;
  assert.equal(
    (await local.db.query("SELECT id FROM outbox_event WHERE type='shift.open'")).length,
    0,
  );
  assert.equal((await local.service.read()).gate, "recover");
});
void test("own opening and a local pending close bypass the recovery gate", async () => {
  const local = await harness();
  await local.outbox.enqueue(
    makeEnvelope({ type: "shift.close", shift_id: SERVER_SHIFT.shift_id }),
  );
  assert.equal((await local.service.read()).recoveryShift, null);
  const opened = await local.service.open();
  await local.project({ ...SERVER_SHIFT, shift_id: opened.opening?.envelope.shift_id });
  assert.equal((await local.service.read()).recoveryShift, null);
  assert.equal((await local.service.read()).gate, null);
});
void test("shift_already_open correction re-bootstraps into recovery and retains the rejected evidence", async () => {
  const local = await harness();
  await local.project(null);
  const opening = (await local.service.open()).opening;
  assert.ok(opening);
  await local.outbox.claimPending(10);
  await local.outbox.settle([
    {
      id: opening.envelope.id,
      action: "reject",
      result: { code: "shift_already_open", params: {} },
    },
  ]);
  const previous = (await local.service.read()).draft;
  local.failBootstrap(true);
  await assert.rejects(local.service.restartRejected(), /Bootstrap unavailable/);
  assert.deepEqual((await local.service.read()).draft, previous);
  local.failBootstrap(false);
  const recovered = await local.service.restartRejected();
  assert.equal(recovered.recoveryShift?.shift_id, SERVER_SHIFT.shift_id);
  assert.equal(recovered.opening, null);
  assert.equal(
    (
      await local.db.query("SELECT local_status FROM outbox_event WHERE id=?", [
        opening.envelope.id,
      ])
    )[0]?.local_status,
    "rejected",
  );
});
void test("reviewed and rejected recovery closes permit a fresh retry while preserving original events", async () => {
  for (const action of ["review", "reject"] as const) {
    const local = await harness();
    await local.service.updateRecovery({ shiftId: SERVER_SHIFT.shift_id, odometer: "12479" });
    await local.service.recover();
    const [close] = await local.outbox.claimPending(10);
    assert.ok(close);
    await local.outbox.settle([
      { id: close.envelope.id, action, result: { code: "odometer_decreased", params: {} } },
    ]);
    assert.equal((await local.service.read()).gate, "recover");
    await local.service.recover();
    const rows = await local.db.query("SELECT id, local_status FROM outbox_event ORDER BY seq");
    assert.equal(rows.length, 2);
    assert.equal(rows[0]?.local_status, action === "review" ? "in_review" : "rejected");
    assert.equal(rows[1]?.local_status, "pending");
    assert.notEqual(rows[0].id, rows[1].id);
  }
});
void test("failed recovery input remains visible and retryable only for its original server shift", async () => {
  const local = await harness();
  const buffer = new DraftBuffer();
  buffer.editRecovery({
    shiftId: SERVER_SHIFT.shift_id,
    odometer: "12479",
    note: "Replacement phone",
  });
  await local.db.runAtomically([
    {
      sql: "CREATE TRIGGER fail_recovery BEFORE UPDATE ON shift_open_state BEGIN SELECT RAISE(ABORT,'Storage failed'); END",
    },
  ]);
  await assert.rejects(buffer.persist(local.service), /could not be saved/);
  assert.deepEqual(buffer.merge(await local.service.read()).recoveryInput, {
    shiftId: SERVER_SHIFT.shift_id,
    odometer: "12479",
    note: "Replacement phone",
  });
  await local.db.runAtomically([{ sql: "DROP TRIGGER fail_recovery" }]);
  await buffer.persist(local.service);
  assert.equal((await local.service.read()).draft?.recovery?.note, "Replacement phone");
  buffer.editRecovery({ shiftId: SERVER_SHIFT.shift_id, odometer: "12999" });
  await local.project({ ...SERVER_SHIFT, shift_id: "44444444-4444-4444-8444-444444444444" });
  assert.equal(buffer.merge(await local.service.read()).recoveryInput?.odometer, "");
  await assert.rejects(buffer.persist(local.service), /could not be saved/);
  assert.equal((await local.service.read()).draft?.recovery?.odometer, "12479");
});
void test("an edit queued while recovery finishes cannot poison later buffered actions", async () => {
  const local = await harness();
  await local.service.updateRecovery({ shiftId: SERVER_SHIFT.shift_id, odometer: "12479" });
  const buffer = new DraftBuffer();
  const { reading, release } = holdRulesVersion(local.store);
  const model = recoveryHook(local.service, buffer);
  const recovery = model.recover();
  await reading;
  buffer.editRecovery({ shiftId: SERVER_SHIFT.shift_id, note: "Typed during saving" });
  const lateEdit = buffer.persist(local.service);
  const handledEdit = lateEdit.catch((error: unknown) => error);
  release();
  assert.equal(await recovery, true);
  assert.equal(await handledEdit, undefined);
  await buffer.persist(local.service);
  buffer.edit({ note: "Next opening remains editable" });
  await buffer.persist(local.service);
  await local.service.open();
  const events = await local.db.query("SELECT type,payload FROM outbox_event ORDER BY seq");
  assert.deepEqual(
    events.map((event) => event.type),
    ["shift.close", "shift.open"],
  );
  const payload = JSON.parse(String(events[1]?.payload)) as Record<string, unknown>;
  assert.equal(payload.note, "Next opening remains editable");
});
void test("a close immediately sent for review retains a late edit whose storage write failed", async () => {
  const local = await harness();
  await local.service.updateRecovery({ shiftId: SERVER_SHIFT.shift_id, odometer: "12479" });
  const buffer = new DraftBuffer();
  const { reading, release } = holdRulesVersion(local.store);
  const readFacts = local.store.readGateFacts.bind(local.store);
  local.store.readGateFacts = async () => {
    const [close] = await local.outbox.claimPending(10);
    if (close)
      await local.outbox.settle([
        { id: close.envelope.id, action: "review", result: { code: "clock_skew", params: {} } },
      ]);
    return readFacts();
  };
  await local.db.runAtomically([
    {
      sql: "CREATE TRIGGER fail_recovery BEFORE UPDATE ON shift_open_state BEGIN SELECT RAISE(ABORT,'SQLITE_FULL'); END",
    },
  ]);
  const recovery = recoveryHook(local.service, buffer).recover();
  await reading;
  buffer.editRecovery({ shiftId: SERVER_SHIFT.shift_id, note: "Keep this failed note" });
  const lateEdit = buffer.persist(local.service).catch((error: unknown) => error);
  release();
  assert.equal(await recovery, true);
  assert.ok((await lateEdit) instanceof OutboxWriteError);
  assert.equal(
    buffer.merge(await local.service.read()).recoveryInput?.note,
    "Keep this failed note",
  );
  await local.db.runAtomically([{ sql: "DROP TRIGGER fail_recovery" }]);
  await buffer.persist(local.service);
  assert.equal((await local.service.read()).draft?.recovery?.note, "Keep this failed note");
});
void test("recovery refuses a closing odometer below the downloaded opening reading", async () => {
  const local = await harness();
  await local.service.updateRecovery({ shiftId: SERVER_SHIFT.shift_id, odometer: "11999" });
  await assert.rejects(local.service.recover(), /opening odometer/);
  assert.equal((await local.db.query("SELECT id FROM outbox_event")).length, 0);
  await local.service.updateRecovery({ shiftId: SERVER_SHIFT.shift_id, odometer: "12000" });
  await local.service.recover();
  assert.equal((await local.db.query("SELECT id FROM outbox_event")).length, 1);
});
void test("a completed buffered recovery can be edited again if its close needs review", async () => {
  const local = await harness();
  const buffer = new DraftBuffer();
  buffer.editRecovery({ shiftId: SERVER_SHIFT.shift_id, odometer: "12479" });
  await buffer.persist(local.service);
  await local.service.recover();
  buffer.completeRecovery(SERVER_SHIFT.shift_id);
  const [close] = await local.outbox.claimPending(10);
  assert.ok(close);
  await local.outbox.settle([
    { id: close.envelope.id, action: "review", result: { code: "clock_skew", params: {} } },
  ]);
  buffer.editRecovery({ shiftId: SERVER_SHIFT.shift_id, odometer: "12480", note: "Corrected" });
  await buffer.persist(local.service);
  assert.equal((await local.service.read()).draft?.recovery?.odometer, "12480");
  await local.service.recover();
  const events = await local.db.query("SELECT payload FROM outbox_event ORDER BY seq");
  const payload = JSON.parse(String(events[1]?.payload)) as Record<string, unknown>;
  assert.equal(payload.odometer_km, 12480);
});
void test("snapshot, recovery draft and the exact-next-opening time boundary survive a database restart", async () => {
  const directory = mkdtempSync(join(tmpdir(), "wolbachia-recovery-"));
  assert.ok(resolve(directory).startsWith(resolve(tmpdir()) + sep));
  const path = join(directory, "phone.sqlite");
  let handle = await openTestDatabase(path);
  const stores = (): TestStores => ({
    db: handle.executor,
    kv: new KvStore(handle.executor),
    outbox: new OutboxRepository(handle.executor, () => FIXED_NOW),
  });
  try {
    const initial = await harness(stores());
    await initial.service.updateRecovery({
      shiftId: SERVER_SHIFT.shift_id,
      odometer: "12479",
      note: "Retained note",
    });
    handle.close();
    handle = await openTestDatabase(path);
    const restarted = await harness(stores(), true);
    const state = await restarted.service.read();
    assert.equal(state.recoveryShift?.shift_id, SERVER_SHIFT.shift_id);
    assert.equal(state.draft?.recovery?.note, "Retained note");
    await restarted.service.recover();
    handle.close();
    handle = await openTestDatabase(path);
    const afterClose = await harness(stores(), true);
    const earlierClock = new Date("2025-01-01T00:00:00Z");
    assert.equal(
      await afterClose.store.openingTime(earlierClock, "another-opening"),
      earlierClock.toISOString(),
    );
    await afterClose.service.open();
    const events = await afterClose.db.query("SELECT device_time FROM outbox_event ORDER BY seq");
    assert.ok(
      Date.parse(String(events[0]?.device_time)) < Date.parse(String(events[1]?.device_time)),
    );
    assert.equal(await afterClose.kv.get("shift_recovery_boundary"), null);
  } finally {
    handle.close();
    rmSync(directory, { recursive: true });
  }
});
