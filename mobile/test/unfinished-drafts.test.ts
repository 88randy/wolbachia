import assert from "node:assert/strict";
import { it } from "node:test";

import { describeDraft } from "../src/features/unfinished-drafts/describe-draft.ts";
import {
  DraftNotDiscardableError,
  UnfinishedDraftsService,
} from "../src/features/unfinished-drafts/service.ts";
import { ReleaseStore } from "../src/features/releases/store.ts";
import { SampleStore } from "../src/features/samples/store.ts";
import { createStores, makeEnvelope } from "./support/factories.ts";
import { releaseDraft } from "./support/release-fixtures.ts";
import { sampleDraft } from "./support/sample-fixtures.ts";

async function setup() {
  const stores = await createStores();
  const discarded: string[] = [];
  const service = new UnfinishedDraftsService({
    db: stores.db,
    discardOvitrap: (id) => {
      discarded.push(id);
      return Promise.resolve();
    },
  });
  return { ...stores, service, discarded };
}

function first<T>(list: readonly T[]): T {
  const [item] = list;
  assert.ok(item !== undefined);
  return item;
}

const count = async (db: Awaited<ReturnType<typeof createStores>>["db"], table: string) =>
  (await db.query(`SELECT COUNT(*) AS n FROM ${table}`))[0]?.n;

void it("discarding a draft removes only that draft and its unbound photos", async () => {
  const h = await setup();
  const release = releaseDraft();
  const sample = sampleDraft();
  await new ReleaseStore(h.db).begin(release, [{ sql: "SELECT 1" }]);
  await new SampleStore(h.db).begin(sample, [{ sql: "SELECT 1" }]);
  await h.db.runAtomically([
    {
      sql: "INSERT INTO attachment_file(id,owner_key,draft_id) VALUES('mine','owner',?)",
      params: [release.eventId],
    },
    {
      sql: "INSERT INTO attachment_file(id,owner_key,draft_id) VALUES('other','owner',?)",
      params: [sample.eventId],
    },
  ]);
  assert.equal((await h.service.list()).length, 2);
  await h.service.discard("release", release.eventId);
  assert.equal(await count(h.db, "release_draft"), 0);
  assert.equal(await count(h.db, "sample_draft"), 1);
  const files = await h.db.query("SELECT id FROM attachment_file");
  assert.deepEqual(
    files.map((row) => row.id),
    ["other"],
  );
  assert.deepEqual(
    (await h.service.list()).map((draft) => draft.kind),
    ["sample"],
  );
});

void it("a draft that has an event is never listed, never discarded and the database refuses to delete it", async () => {
  const h = await setup();
  const event = makeEnvelope();
  await h.outbox.enqueue(event);
  await h.db.query("INSERT INTO fuel_draft(id,owner_key,draft,event_id) VALUES('f1','owner',?,?)", [
    JSON.stringify({ eventId: "f1", motorcycleCode: "M-1" }),
    event.id,
  ]);
  assert.deepEqual(await h.service.list(), []);
  await assert.rejects(() => h.service.discard("fuel", "f1"), DraftNotDiscardableError);
  await assert.rejects(async () => h.db.query("DELETE FROM fuel_draft WHERE id='f1'"));
  assert.equal(await count(h.db, "fuel_draft"), 1);
});

void it("the open-shift draft is listed as continue-only and cannot be discarded", async () => {
  const h = await setup();
  await h.db.query("INSERT INTO shift_open_state(slot,draft) VALUES(1,?)", [
    JSON.stringify({ clientShiftId: "c", openingEventId: "o-1", motorcycle_code: "M-9" }),
  ]);
  const draft = first(await h.service.list());
  assert.equal(draft.kind, "shiftOpen");
  assert.equal(draft.keepReason, "shift");
  assert.deepEqual(draft.resume, { name: "openShift" });
  await assert.rejects(() => h.service.discard("shiftOpen", "o-1"), DraftNotDiscardableError);
  assert.equal(await count(h.db, "shift_open_state"), 1);
});

void it("an unfinished lifecycle draft is archived and dropped in one step", async () => {
  const h = await setup();
  const draft = {
    eventId: "11111111-1111-4111-8111-111111111111",
    kind: "relocate",
    ovitrapId: "22222222-2222-4222-8222-222222222222",
    point: { id: "p", code: "P-7" },
    manualCapture: false,
    deviceTime: "2026-12-01T10:00:00.000Z",
  };
  await h.db.query("INSERT INTO lifecycle_draft(slot,draft) VALUES(1,?)", [JSON.stringify(draft)]);
  const row = first(await h.service.list());
  assert.equal(row.label, "P-7");
  assert.deepEqual(row.resume, {
    name: "ovitrapRelocate",
    ovitrapId: draft.ovitrapId,
    manualCapture: false,
  });
  await h.service.discard("lifecycle", draft.eventId);
  assert.equal(await count(h.db, "lifecycle_draft"), 0);
  assert.equal(await count(h.db, "lifecycle_archive"), 1);
});

void it("the ovitrap draft is discarded through the capture's own discard", async () => {
  const h = await setup();
  await h.db.query("INSERT INTO ovitrap_draft(slot,draft) VALUES(1,?)", [
    JSON.stringify({ eventId: "e-1", point: { code: "OV-1" }, deviceTime: "2026-12-01T10:00:00Z" }),
  ]);
  await h.service.discard("ovitrap", "e-1");
  assert.deepEqual(h.discarded, ["e-1"]);
});

void it("each kind resumes on its existing screen with its own parameters", () => {
  const release = JSON.stringify({
    eventId: "r",
    manualCapture: true,
    pins: { task: { id: "t", release_point_code: "RP-1" }, device: { id: "d" } },
  });
  assert.deepEqual(describeDraft("release", release, false).resume, {
    name: "releaseCapture",
    taskId: "t",
    deviceId: "d",
    manualCapture: true,
  });
  assert.equal(describeDraft("release", release, false).label, "RP-1");
  assert.equal(describeDraft("release", release, true).keepReason, "chain");
  assert.deepEqual(describeDraft("fuel", "{}", false).resume, { name: "fuel" });
  assert.deepEqual(describeDraft("incident", "{}", false).resume, { name: "incidents" });
  assert.deepEqual(describeDraft("supplyReceipt", "{}", false).resume, { name: "supplyReceipt" });
  assert.deepEqual(describeDraft("ovitrap", "not json", false).resume, { name: "ovitrapCapture" });
  assert.equal(describeDraft("fuel", "{}", false).startedAt, null);
});
