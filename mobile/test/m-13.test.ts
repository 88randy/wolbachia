import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { KvStore } from "../src/db/kv-store.ts";
import type { SqlExecutor } from "../src/db/sql.ts";
import { communityStatus } from "../src/features/community/community-status.ts";
import { CommunityError, communityEvent, readOptions } from "../src/features/community/domain.ts";
import { CommunityService } from "../src/features/community/service.ts";
import type { CommunityDraft, CommunityOptions } from "../src/features/community/types.ts";
import { OutboxRepository } from "../src/outbox/outbox-repository.ts";
import { runSyncPass, SYNC_BATCH_SIZE } from "../src/sync/sync-pass.ts";
import { OWNER } from "./support/attachment-fixtures.ts";
import { accepted, answer, scriptedTransport } from "./support/scripted-transport.ts";
import { openTestDatabase } from "./support/sqlite-executor.ts";

const id = (suffix: number) => `13000000-0000-4000-8000-${String(suffix).padStart(12, "0")}`;
const NOW = new Date("2026-12-03T16:00:00.000Z");
const TYPE_TALK = id(1);
const TYPE_OTHER = id(2);
const ZONE = id(3);
const OPTIONS: CommunityOptions = {
  catalogVersion: "catalog-13",
  rulesVersion: "rules-13",
  types: [
    { id: TYPE_TALK, label_es: "Plática", label_en: "Talk", is_other: false, sort: 1 },
    { id: TYPE_OTHER, label_es: "Otra", label_en: "Other", is_other: true, sort: 9 },
  ],
  zones: [{ id: ZONE, code: "B-13", quadrant_code: "Q-1" }],
};
const DRAFT: CommunityDraft = {
  eventId: id(10),
  typeId: TYPE_TALK,
  zoneId: ZONE,
  attendance: 12,
  agreements: "Cubrir los cacharros",
  otherText: "",
  incidentId: null,
};
const SHIFT = { id: id(20), guard: { sql: "SELECT 1", params: [] } };

function compose(db: SqlExecutor, overrides: { download?: () => Promise<CommunityOptions> } = {}) {
  const outbox = new OutboxRepository(db, () => NOW);
  const service = new CommunityService({
    db,
    engine: { enqueue: (event, extra) => outbox.enqueue(event, extra) },
    current: () => ({ owner: OWNER, sessionId: "session-13" }),
    canCapture: () => true,
    shift: () => Promise.resolve(SHIFT),
    download: overrides.download ?? (() => Promise.resolve(OPTIONS)),
    uuid: () => id(11),
    now: () => NOW,
  });
  return { service, outbox, kv: new KvStore(db) };
}
async function ready(db: SqlExecutor) {
  const local = compose(db);
  await local.service.refresh();
  return local;
}
async function eventRows(db: SqlExecutor) {
  return db.query("SELECT id,type,payload,local_status FROM outbox_event");
}
function codeOf(promise: Promise<unknown>) {
  return promise.then(
    () => null,
    (error: unknown) => (error instanceof CommunityError ? error.code : "other"),
  );
}

void test("payload is the closed aggregate contract: Other needs text, zero is a valid total, no identity field", () => {
  const draft = { ...DRAFT, attendance: 0 };
  const event = communityEvent({
    draft,
    options: OPTIONS,
    incidentIds: [],
    shiftId: SHIFT.id,
    deviceTime: NOW.toISOString(),
  });
  assert.deepEqual(Object.keys(event.payload).sort(), [
    "agreements",
    "attendance",
    "incident_id",
    "other_text",
    "type_id",
    "zone_id",
  ]);
  assert.equal(event.type, "community.activity");
  assert.equal(event.id, DRAFT.eventId);
  assert.equal(event.payload.attendance, 0);
  assert.equal(event.catalog_version, "catalog-13");
  assert.equal(event.rules_version, "rules-13");
  const other = { ...DRAFT, typeId: TYPE_OTHER, otherText: "  " };
  const build =
    (value: CommunityDraft, incidentIds: readonly string[] = []) =>
    () =>
      communityEvent({
        draft: value,
        options: OPTIONS,
        incidentIds,
        shiftId: null,
        deviceTime: NOW.toISOString(),
      });
  assert.throws(build(other), { code: "other_required" });
  assert.equal(build({ ...other, otherText: " Feria " })().payload.other_text, "Feria");
  assert.throws(build({ ...DRAFT, attendance: -1 }), { code: "attendance_invalid" });
  assert.throws(build({ ...DRAFT, attendance: 1.5 }), { code: "attendance_invalid" });
  assert.throws(build({ ...DRAFT, typeId: id(99) }), { code: "type_required" });
  assert.throws(build({ ...DRAFT, zoneId: id(98) }), { code: "zone_required" });
  assert.throws(build({ ...DRAFT, agreements: "x".repeat(1001) }), { code: "text_long" });
});

void test("a complaint links only to an incident this courier reported; a foreign id never resolves", async (t) => {
  const database = await openTestDatabase(":memory:");
  t.after(() => {
    database.close();
  });
  const { service, outbox } = await ready(database.executor);
  const own = id(30);
  await outbox.enqueue({
    id: own,
    type: "incident.report",
    schema_version: 1,
    device_time: NOW.toISOString(),
    payload: { description: "x" },
    shift_id: null,
    gps: null,
    rules_version: "r",
    catalog_version: "c",
    manual_capture: true,
    voids_event_id: null,
  });
  assert.deepEqual(
    (await service.read()).incidents.map((item) => item.id),
    [own],
  );
  assert.equal(
    await codeOf(service.submit({ ...DRAFT, incidentId: id(31) })),
    "incident_unavailable",
  );
  assert.equal((await eventRows(database.executor)).length, 1);
  await service.submit({ ...DRAFT, incidentId: own });
  const [, activity] = await eventRows(database.executor);
  const payload = JSON.parse(String(activity?.payload)) as { incident_id: string };
  assert.equal(payload.incident_id, own);
});

void test("offline: a refused or failed local write keeps the draft and never claims Saved", async (t) => {
  const database = await openTestDatabase(":memory:");
  t.after(() => {
    database.close();
  });
  const { service } = await ready(database.executor);
  await service.saveDraft(DRAFT);
  assert.equal(
    await codeOf(service.submit({ ...DRAFT, typeId: TYPE_OTHER, otherText: "" })),
    "other_required",
  );
  const failing = new CommunityService({
    db: database.executor,
    engine: { enqueue: () => Promise.reject(new Error("disk full")) },
    current: () => ({ owner: OWNER, sessionId: "session-13" }),
    canCapture: () => true,
    shift: () => Promise.resolve(SHIFT),
    download: () => Promise.resolve(OPTIONS),
    uuid: () => id(11),
    now: () => NOW,
  });
  await assert.rejects(failing.submit(DRAFT), /disk full/);
  assert.equal((await eventRows(database.executor)).length, 0);
  assert.deepEqual((await service.read()).draft, DRAFT);
});

void test("without a downloaded copy the phone refuses; a failed refresh keeps the previous copy", async (t) => {
  const database = await openTestDatabase(":memory:");
  t.after(() => {
    database.close();
  });
  const offline = compose(database.executor, {
    download: () => Promise.reject(new Error("offline")),
  });
  assert.equal(await codeOf(offline.service.submit(DRAFT)), "options_unavailable");
  assert.equal((await offline.service.read()).options, null);
  await ready(database.executor);
  await assert.rejects(offline.service.refresh(), /offline/);
  assert.deepEqual((await offline.service.read()).options, OPTIONS);
});

void test("restart: the draft and the saved event survive; the retry syncs the original UUID once and keeps the answer", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "m13-"));
  const path = join(dir, "phone.db");
  const first = await openTestDatabase(path);
  const before = await ready(first.executor);
  await before.service.saveDraft(DRAFT);
  first.close();

  const second = await openTestDatabase(path);
  const after = compose(second.executor);
  assert.deepEqual((await after.service.read()).draft, DRAFT);
  const saved = await after.service.submit(DRAFT);
  assert.equal(saved, DRAFT.eventId);
  assert.equal(
    (await after.service.read()).draft.eventId,
    id(11),
    "the cleared draft starts a new event",
  );
  second.close();

  const third = await openTestDatabase(path);
  const last = compose(third.executor);
  t.after(() => {
    third.close();
  });
  t.after(() => rm(dir, { recursive: true, force: true }));
  assert.equal((await last.service.event(saved))?.status, "pending");
  assert.equal(
    communityStatus(await last.service.event(saved)).key,
    "mobile.community.statusSaved",
  );
  const scripted = scriptedTransport([answer([accepted(saved)]), answer([]), answer([])]);
  const deps = {
    outbox: last.outbox,
    kv: last.kv,
    transport: scripted.transport,
    deviceId: id(40),
    now: () => NOW,
  };
  await runSyncPass(deps, { batchSize: SYNC_BATCH_SIZE });
  await runSyncPass(deps, { batchSize: SYNC_BATCH_SIZE });
  const sent = scripted.requests.flatMap((request) => request.events.map((event) => event.id));
  assert.deepEqual(sent, [saved], "the original UUID is delivered once, never twice");
  const delivered = await last.service.event(saved);
  assert.equal(delivered?.status, "sent");
  assert.equal(delivered.result?.code, "accepted");
  assert.equal(communityStatus(delivered).key, "mobile.community.statusReceived");
});

void test("saved on the phone, received by the server and in review are three different messages", () => {
  const base = {
    seq: 1,
    attempts: 0,
    lastError: null,
    result: null,
    envelope: communityEvent({
      draft: DRAFT,
      options: OPTIONS,
      incidentIds: [],
      shiftId: null,
      deviceTime: NOW.toISOString(),
    }),
  };
  const keys = (["pending", "sending", "sent", "in_review", "rejected", "error"] as const).map(
    (status) => communityStatus({ ...base, status }).key,
  );
  assert.deepEqual(keys, [
    "mobile.community.statusSaved",
    "mobile.community.statusSaved",
    "mobile.community.statusReceived",
    "mobile.community.statusReview",
    "mobile.community.statusRejected",
    "mobile.community.statusError",
  ]);
});

void test("the catalog snapshot is read as the object the server sends", () => {
  const options = readOptions({
    catalog: {
      version: "v9",
      catalogs: [
        {
          slug: "community-activity-type",
          items: [
            { id: TYPE_OTHER, label_es: "Otra", label_en: "", is_other: true, sort: 1 },
            { id: TYPE_TALK, label_es: "Plática", label_en: "Talk", is_other: false, sort: 5 },
          ],
        },
      ],
    },
    rules: { version: "r9", parameters: [] },
    zones: [{ id: ZONE, code: "B-13", quadrant_code: "Q-1", center_id: id(5) }],
  });
  assert.deepEqual(
    options.types.map((type) => type.id),
    [TYPE_TALK, TYPE_OTHER],
    "Other goes last",
  );
  assert.equal(options.catalogVersion, "v9");
  assert.equal(options.rulesVersion, "r9");
  assert.deepEqual(options.zones, [{ id: ZONE, code: "B-13", quadrant_code: "Q-1" }]);
  assert.throws(() => readOptions({ catalog: [], rules: {}, zones: [] }));
});
