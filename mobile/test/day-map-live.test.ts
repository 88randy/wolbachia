import assert from "node:assert/strict";
import { test } from "node:test";
import { ObservableSqlExecutor } from "../src/db/observable-sql-executor.ts";
import { OutboxWorkOverlay } from "../src/features/day/local-work.ts";
import { buildDay } from "../src/features/day/domain.ts";
import type { AssignedTask } from "../src/features/day/types.ts";
import { createTestDatabase } from "./support/sqlite-executor.ts";
import { makeDraft, POINT, CATALOG } from "./support/m-08-fixtures.ts";
import {
  hydrateLifecycleCaptureFixture,
  fixtureBundle,
} from "./support/lifecycle-capture-fixture.ts";
import { publishSnapshots } from "./support/m-08-harness.ts";
import { OvitrapStore } from "../src/features/ovitrap-check/store.ts";
import { captureEvent } from "../src/features/ovitrap-check/events.ts";
import { OutboxRepository } from "../src/outbox/outbox-repository.ts";
import { makeEnvelope } from "./support/factories.ts";
import { releaseDraft } from "./support/release-fixtures.ts";
import { ReleaseStore } from "../src/features/releases/store.ts";
import { DayStore } from "../src/features/day/store.ts";

const CAPTURE_TIME = "2026-11-30T12:00:00.000Z";
const TASK: AssignedTask = {
  id: "task-check",
  point_code: POINT.code,
  point_id: POINT.id,
  courier: "courier-1",
  action: "check",
  date: "2026-11-30",
  risk: "normal",
  version: "1",
  quadrant_id: "quadrant-1",
  history: [],
};
const DRAFT = makeDraft({
  deviceTime: CAPTURE_TIME,
  catalog: {
    ...CATALOG,
    findings: CATALOG.findings.map((item) =>
      item.code === "fine" ? { ...item, label_es: "Con agua", label_en: "Water present" } : item,
    ),
  },
});
async function readTask(db: ObservableSqlExecutor) {
  const task = buildDay({
    tasks: [{ task: TASK, isKept: false, serverCompletion: false }],
    work: await new OutboxWorkOverlay(db).read(),
    location: { kind: "unavailable" },
    now: new Date(CAPTURE_TIME),
    epiWeek: null,
  }).tasks[0];
  assert.ok(task);
  return task;
}

for (const [ack, expected] of [
  ["accept", "sent"],
  ["review", "inReview"],
  ["reject", "rejected"],
] as const)
  void test(`day map follows committed start, save, ${ack} and void without reopening`, async () => {
    const db = new ObservableSqlExecutor(await createTestDatabase());
    const captureStore = new OvitrapStore(db);
    await publishSnapshots(captureStore, {
      catalog: DRAFT.catalog,
      rules: DRAFT.rules,
      assignment: DRAFT.assignment,
    });
    await hydrateLifecycleCaptureFixture(db, DRAFT.assignment);
    const outbox = new OutboxRepository(db, () => new Date(CAPTURE_TIME));
    let nextRead: Promise<Awaited<ReturnType<typeof readTask>>> = readTask(db);
    let notifications = 0;
    const stop = db.subscribeChanges(() => {
      notifications++;
      nextRead = readTask(db);
    });
    assert.equal((await nextRead).mapStatus, "pending");
    await captureStore.begin(DRAFT);
    assert.equal((await nextRead).mapStatus, "inProgress");
    await outbox.enqueue(
      captureEvent(DRAFT),
      captureStore.commitStatements(DRAFT, (await captureStore.read()).draftVersion),
    );
    const saved = await nextRead;
    assert.equal(saved.mapStatus, "done");
    assert.equal(saved.lastCaptureTime, CAPTURE_TIME);
    assert.deepEqual(saved.lastCaptureResult, { es: "Con agua", en: "Water present" });
    const beforeClaim = notifications;
    const claimed = await outbox.claimPending(1, { fence: null, isFinal: false });
    assert.equal(claimed[0]?.status, "sending");
    assert.equal(notifications, beforeClaim + 1, "the real CTE claim notifies the day reader");
    await outbox.settle([{ id: DRAFT.eventId, action: ack }]);
    assert.equal((await nextRead).mapStatus, expected);
    await outbox.enqueue(
      makeEnvelope({ id: "void-10", type: "record.void", voids_event_id: DRAFT.eventId }),
    );
    assert.equal((await nextRead).mapStatus, "pending");
    await outbox.claimPending(1, { fence: null, isFinal: false });
    await outbox.settle([{ id: "void-10", action: "reject" }]);
    assert.equal((await nextRead).mapStatus, expected, "a rejected void does not hide its source");
    stop();
  });

void test("database notifications follow commit only and unsubscribe without polling", async () => {
  const db = new ObservableSqlExecutor(await createTestDatabase());
  let notifications = 0;
  const stop = db.subscribeChanges(() => {
    notifications += 1;
  });
  await db.query("SELECT * FROM ovitrap_draft");
  await assert.rejects(
    db.runAtomically([
      { sql: "INSERT INTO ovitrap_draft(slot,draft) VALUES(1,'{}')" },
      { sql: "INSERT INTO ovitrap_draft(slot,draft) VALUES(1,'{}')" },
    ]),
  );
  assert.equal(notifications, 0);
  assert.deepEqual(await db.query("SELECT * FROM ovitrap_draft"), []);
  await db.query("INSERT INTO ovitrap_draft(slot,draft) VALUES(1,'{}')");
  assert.equal(notifications, 1);
  stop();
  await db.query("DELETE FROM ovitrap_draft");
  assert.equal(notifications, 1);
});

void test("a failing observer cannot reject a committed capture or block another observer", async (context) => {
  context.mock.method(console, "warn", () => undefined);
  const db = new ObservableSqlExecutor(await createTestDatabase());
  db.subscribeChanges(() => {
    throw new Error("stale-view");
  });
  let observed = false;
  db.subscribeChanges(() => {
    observed = true;
  });
  await db.query("INSERT INTO ovitrap_draft(slot,draft) VALUES(1,'{}')");
  assert.equal(observed, true);
  assert.equal((await db.query("SELECT draft FROM ovitrap_draft"))[0]?.draft, "{}");
});

void test("release work joins its exact task and current owner, never another action at the point", async () => {
  const db = new ObservableSqlExecutor(await createTestDatabase());
  await hydrateLifecycleCaptureFixture(db, DRAFT.assignment);
  const [context] = await db.query(
    "SELECT json_extract(value,'$.ownerKey') AS owner FROM kv WHERE key='lifecycle_capture_context'",
  );
  assert.equal(typeof context?.owner, "string");
  const draft = releaseDraft({ ownerKey: String(context?.owner) });
  await new ReleaseStore(db).begin(draft, []);
  const work = await new OutboxWorkOverlay(db).read();
  const tasks = [TASK, { ...TASK, id: draft.pins.task.id, action: "release" as const }];
  const view = buildDay({
    tasks: tasks.map((task) => ({ task, isKept: false, serverCompletion: false })),
    work,
    location: { kind: "unavailable" },
    now: new Date(CAPTURE_TIME),
    epiWeek: null,
  });
  assert.equal(view.tasks.find(({ task }) => task.id === TASK.id)?.mapStatus, "pending");
  assert.equal(
    view.tasks.find(({ task }) => task.id === draft.pins.task.id)?.mapStatus,
    "inProgress",
  );
  await db.query(
    "UPDATE kv SET value=json_set(value,'$.ownerKey','another-owner') WHERE key='lifecycle_capture_context'",
  );
  assert.deepEqual(await new OutboxWorkOverlay(db).read(), []);
});

void test("a pending point shows only its unique current active ovitrap code before any capture", async () => {
  const db = await createTestDatabase();
  const store = new DayStore(db);
  const base = fixtureBundle(DRAFT.assignment);
  const trap = { ...base.ovitraps[0], code: "OVT-0010" };
  const body = {
    ...base,
    assignments: [
      {
        id: TASK.id,
        kind: "task",
        code: TASK.point_code,
        point: TASK.point_id,
        quadrant_id: POINT.id,
        courier: TASK.courier,
        revision: 1,
        action: "check",
        date: TASK.date,
        category: "normal",
        is_completed: false,
      },
    ],
    ovitraps: [trap],
  };
  await store.replace(body, new Date(CAPTURE_TIME));
  assert.equal((await store.read()).tasks[0]?.ovitrapCode, "OVT-0010");
  await store.replace(
    { ...body, ovitraps: [{ ...trap, is_retired: true }] },
    new Date(CAPTURE_TIME),
  );
  assert.equal((await store.read()).tasks[0]?.ovitrapCode, undefined);
  await store.replace(
    {
      ...body,
      ovitraps: [
        trap,
        {
          ...trap,
          id: "00000000-0000-4000-8000-000000000099",
          client_uuid: "00000000-0000-4000-8000-000000000099",
          code: "OVT-0099",
        },
      ],
    },
    new Date(CAPTURE_TIME),
  );
  assert.equal(
    (await store.read()).tasks[0]?.ovitrapCode,
    undefined,
    "ambiguous physicals provide no guessed code",
  );
});
