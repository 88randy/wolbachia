import assert from "node:assert/strict";
import { test } from "node:test";
import { ShiftOpenService } from "../src/features/shift-open/service.ts";
import { ShiftOpenStore } from "../src/features/shift-open/store.ts";
import { ShiftCloseService } from "../src/features/shift-close/service.ts";
import { homeNext } from "../src/features/shift-open/home-next.ts";
import { ownerKey } from "../src/attachments/types.ts";
import { toOutboxEvent } from "../src/outbox/outbox-event.ts";
import { DayStore } from "../src/features/day/store.ts";
import { SyncEngine } from "../src/sync/sync-engine.ts";
import { createStores, FIXED_NOW, FIXED_DEVICE_ID, makeEnvelope } from "./support/factories.ts";
import { answer, scriptedTransport } from "./support/scripted-transport.ts";
import { projectionBundle, PROJECTION_IDENTITY } from "./support/lifecycle-projection-fixtures.ts";
import { RECEIPT_PROFILE } from "./support/m-05-fixtures.ts";
import { componentHarness } from "./support/m-09-render.ts";
import type { HomeNextModel } from "../src/features/shift-open/use-home-next.ts";
import type { ShiftSnapshot } from "../src/features/shift-open/service.ts";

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

for (const openingStatus of ["sending", "sent"] as const) {
  void test(`Home blocks recovery while the ${openingStatus} local opening remains unclosed`, async () => {
    const local = await harness();
    const opened = await local.service.open();
    assert.ok(opened.opening);
    await local.outbox.claimPending(10);
    if (openingStatus === "sent")
      await local.outbox.settle([{ id: opened.opening.envelope.id, action: "accept" }]);
    await local.project(SERVER_SHIFT);
    const state = await local.service.read();
    assert.equal(state.opening?.status, openingStatus);
    assert.equal(state.gate, "recover");
    assert.equal(homeNext(state), "blocked");
  });
}

function closingFor(local: Awaited<ReturnType<typeof harness>>) {
  return new ShiftCloseService({
    db: local.db,
    now: () => FIXED_NOW,
    uuid: () => "22222222-2222-4222-8222-222222222222",
    identity: () => ownerKey(PROJECTION_IDENTITY.owner),
    pending: () => Promise.resolve([]),
    serialize: (write) => write(),
    notify: () => {
      local.service.notifyLocalClose();
    },
  });
}

async function startFromHome(service: ShiftOpenService, state: ShiftSnapshot) {
  const routes: string[] = [];
  const pending: { completion: Promise<boolean> | null } = { completion: null };
  const renderer = componentHarness({
    locale: "es-MX",
    scheme: "light",
    fontScale: 1.3,
    stubs: {
      "use-organization-time-zone.ts": { useOrganizationTimeZone: () => "America/Mexico_City" },
      "NavigationProvider.tsx": {
        useNavigation: () => ({
          push: (route: { readonly name: string }) => routes.push(route.name),
        }),
      },
    },
  });
  const model = renderer.invoke("mobile/src/features/shift-open/use-home-next.ts", "useHomeNext", {
    state,
    service,
    run: (action: () => Promise<unknown>) => {
      pending.completion = action().then(() => true);
      return pending.completion;
    },
  }) as HomeNextModel;
  assert.equal(model.next, "closed");
  assert.ok(model.go);
  model.go();
  assert.ok(pending.completion);
  assert.equal(await pending.completion, true);
  assert.deepEqual(routes, ["openShift"]);
  return service.read();
}

for (const closeStatus of ["pending", "sent"] as const) {
  void test(`a ${closeStatus} local close leaves Home ready to start and recover the server shift`, async () => {
    const local = await harness();
    const opened = await local.service.open();
    assert.ok(opened.opening);
    await local.outbox.claimPending(10);
    await local.outbox.settle([{ id: opened.opening.envelope.id, action: "accept" }]);
    await local.project(SERVER_SHIFT);
    const closing = closingFor(local);
    await closing.start();
    await closing.update({ odometer: "12490" });
    const closed = await closing.close();
    assert.ok(closed.draft);
    if (closeStatus === "sent") {
      await local.outbox.claimPending(10);
      await local.outbox.settle([{ id: closed.draft.closeEventId, action: "accept" }]);
    }
    const afterClose = await local.service.read();
    assert.equal(afterClose.locallyClosedAt, FIXED_NOW.toISOString());
    assert.equal(afterClose.gate, "recover");
    assert.equal(homeNext(afterClose), "closed");
    const started = await startFromHome(local.service, afterClose);
    assert.equal(started.opening, null);
    assert.equal(homeNext(started), "recover");
    await local.service.updateRecovery({
      shiftId: SERVER_SHIFT.shift_id,
      odometer: "12500",
      note: "Recovered after closing the previous local shift",
    });
    assert.equal((await local.service.read()).draft?.recovery?.odometer, "12500");
    await local.service.recover();
    await local.service.update({ motorcycle_code: "M-03" });
    await local.service.update({
      checks: [{ item: "brakes", result: "ok" }],
      odometer_km: "12500",
    });
    const reopened = await local.service.open();
    assert.ok(reopened.opening);
    const events = (await local.db.query("SELECT * FROM outbox_event ORDER BY seq")).map(
      toOutboxEvent,
    );
    const [originalOpening, localClose, recoveryClose, newOpening] = events;
    assert.equal(events.length, 4);
    assert.ok(originalOpening);
    assert.ok(localClose);
    assert.ok(recoveryClose);
    assert.ok(newOpening);
    assert.deepEqual(originalOpening.envelope, opened.opening.envelope);
    assert.equal(originalOpening.status, "sent");
    assert.equal(localClose.status, closeStatus);
    assert.equal(localClose.envelope.shift_id, opened.opening.envelope.shift_id);
    assert.equal(recoveryClose.envelope.type, "shift.close");
    assert.equal(recoveryClose.envelope.shift_id, SERVER_SHIFT.shift_id);
    assert.equal(recoveryClose.envelope.payload.odometer_km, 12500);
    assert.equal(
      recoveryClose.envelope.payload.note,
      "Recovered after closing the previous local shift",
    );
    assert.equal(newOpening.envelope.id, reopened.opening.envelope.id);
    assert.ok(
      Date.parse(recoveryClose.envelope.device_time) < Date.parse(newOpening.envelope.device_time),
    );
    assert.equal(reopened.recoveryShift, null);
    assert.equal(homeNext(reopened), "route");
  });
}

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
  const parked = await local.service.read();
  assert.deepEqual(parked.recoveryParked, { odometer: "12500", note: "" });
  // An edit while the close is parked is ignored: the retry resends the original values.
  await local.service.updateRecovery({
    shiftId: SERVER_SHIFT.shift_id,
    odometer: "12900",
    note: "Later edit",
  });
  assert.equal((await local.service.read()).draft?.recovery?.odometer, "12500");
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

async function sentOpening(local: Awaited<ReturnType<typeof harness>>) {
  const opened = await local.service.open();
  assert.ok(opened.opening);
  await local.outbox.claimPending(10);
  await local.outbox.settle([{ id: opened.opening.envelope.id, action: "accept" }]);
  await local.project(SERVER_SHIFT);
  return opened.opening;
}

void test("superseding a sent opening keeps its history and unsent work, then recovers the server shift", async () => {
  const local = await harness();
  const opening = await sentOpening(local);
  const unsent = makeEnvelope({ shift_id: opening.envelope.shift_id });
  await local.outbox.enqueue(unsent);
  const blocked = await local.service.read();
  assert.equal(homeNext(blocked), "blocked");
  const next = await local.service.supersede();
  assert.equal(next.opening, null);
  assert.equal(homeNext(next), "recover");
  const [archive] = await local.db.query("SELECT * FROM shift_superseded");
  assert.ok(archive);
  assert.equal(archive.opening_event_id, opening.envelope.id);
  assert.equal(archive.server_shift_id, SERVER_SHIFT.shift_id);
  assert.equal((JSON.parse(String(archive.draft)) as { odometer_km: string }).odometer_km, "12480");
  const rows = await local.db.query("SELECT id, local_status FROM outbox_event ORDER BY seq");
  assert.deepEqual(
    rows.map((row) => [row.id, row.local_status]),
    [
      [opening.envelope.id, "sent"],
      [unsent.id, "pending"],
    ],
  );
  await local.service.updateRecovery({ shiftId: SERVER_SHIFT.shift_id, odometer: "12500" });
  await local.service.recover();
  await local.service.update({ motorcycle_code: "M-03" });
  await local.service.update({ checks: [{ item: "brakes", result: "ok" }], odometer_km: "12500" });
  const reopened = await local.service.open();
  assert.ok(reopened.opening);
  assert.notEqual(reopened.opening.envelope.id, opening.envelope.id);
  assert.equal(homeNext(reopened), "route");
});

void test("a pending, closed or already superseded opening is never superseded", async () => {
  const pending = await harness();
  await pending.service.open();
  await pending.project(SERVER_SHIFT);
  await assert.rejects(pending.service.supersede(), /No sent opening/);
  await assert.rejects(
    pending.db.runAtomically([
      {
        sql: "INSERT INTO shift_superseded VALUES((SELECT id FROM outbox_event LIMIT 1),'{}',?,?)",
        params: [SERVER_SHIFT.shift_id, "x"],
      },
    ]),
    /only a sent, unclosed opening/,
  );
  const closed = await harness();
  await sentOpening(closed);
  const closing = closingFor(closed);
  await closing.start();
  await closing.update({ odometer: "12490" });
  await closing.close();
  await assert.rejects(closed.service.supersede(), /No sent opening/);
  const twice = await harness();
  await sentOpening(twice);
  await twice.service.supersede();
  await assert.rejects(twice.service.supersede(), /No sent opening/);
  assert.equal((await twice.db.query("SELECT 1 FROM shift_superseded")).length, 1);
});

void test("a local close of A that lands after the read wins the race: nothing is archived", async () => {
  const local = await harness();
  const opening = await sentOpening(local);
  const { guard } = await local.service.readWithGuard();
  const stale = await local.service.read();
  const closing = closingFor(local);
  await closing.start();
  await closing.update({ odometer: "12490" });
  await closing.close();
  const draft = stale.draft as NonNullable<typeof stale.draft>;
  await local.store.supersedeOpening(guard, {
    eventId: opening.envelope.id,
    draft,
    serverShiftId: SERVER_SHIFT.shift_id,
    next: draft,
    at: FIXED_NOW.toISOString(),
  });
  assert.equal((await local.db.query("SELECT 1 FROM shift_superseded")).length, 0);
  assert.equal((await local.store.read()).opening?.envelope.id, opening.envelope.id);
});

void test("a restart in the middle of superseding rolls back whole and a new instance can retry", async () => {
  const local = await harness();
  const opening = await sentOpening(local);
  await local.db.runAtomically([
    {
      sql: "CREATE TRIGGER fail_slot BEFORE UPDATE ON shift_open_state BEGIN SELECT RAISE(ABORT,'Storage failed'); END",
    },
  ]);
  await assert.rejects(local.service.supersede(), /Storage failed/);
  assert.equal((await local.db.query("SELECT 1 FROM shift_superseded")).length, 0);
  assert.equal((await local.store.read()).opening?.envelope.id, opening.envelope.id);
  await local.db.runAtomically([{ sql: "DROP TRIGGER fail_slot" }]);
  const restarted = new ShiftOpenService({
    store: new ShiftOpenStore(local.db),
    engine: {} as never, // supersede() never touches the engine
    now: () => FIXED_NOW,
    uuid: () => "44444444-4444-4444-8444-444444444444",
    maps: { prepare: () => Promise.reject(new Error("Unused map")) },
    photos: { capture: () => Promise.resolve({ status: "unavailable" }) },
  });
  const after = await restarted.supersede();
  assert.equal(after.opening, null);
  assert.equal(after.draft?.clientShiftId, "44444444-4444-4444-8444-444444444444");
  assert.equal((await local.db.query("SELECT 1 FROM shift_superseded")).length, 1);
  assert.equal((await restarted.read()).recoveryShift?.shift_id, SERVER_SHIFT.shift_id);
});
