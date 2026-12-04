import assert from "node:assert/strict";
import { test } from "node:test";
import { AttachmentStore } from "../src/attachments/attachment-store.ts";
import { setStatement } from "../src/db/kv-store.ts";
import { DayBundleService } from "../src/features/day/bundle-service.ts";
import { DayStore } from "../src/features/day/store.ts";
import { checkPayload } from "../src/features/ovitrap-check/domain.ts";
import { LabelPoolStore } from "../src/features/ovitrap-check/label-pool.ts";
import { createScanner } from "../src/features/scanner/create-scanner.ts";
import { ScannerSession } from "../src/features/scanner/scanner-session.ts";
import { harness, prepareCheck, engineFor } from "./support/m-08-harness.ts";
import { ASSIGNMENT, CATALOG, RULES } from "./support/m-08-fixtures.ts";
import { fixtureBundle } from "./support/lifecycle-capture-fixture.ts";
import { PROJECTION_IDENTITY, PROJECTION_NOW } from "./support/lifecycle-projection-fixtures.ts";
import { scriptedTransport, answer, accepted } from "./support/scripted-transport.ts";
import { upsertTask } from "../src/features/day/projection-statements.ts";
import type { FutureTaskWarning } from "../src/features/scanner/future-task.ts";
import { NO_EARLY_REASON } from "../src/features/scanner/use-future-task-warning.ts";

async function scannerHarness(
  overrides: Parameters<typeof harness>[1] = {},
  now: () => Date = () => PROJECTION_NOW,
) {
  const local = await harness(undefined, overrides);
  await new AttachmentStore(local.db).bindSession(PROJECTION_IDENTITY);
  await local.db.runAtomically([
    setStatement(
      "session_profile",
      JSON.stringify({
        issuer: PROJECTION_IDENTITY.owner.issuer,
        sessionId: PROJECTION_IDENTITY.sessionId,
        userId: PROJECTION_IDENTITY.owner.userId,
        organization: {
          id: PROJECTION_IDENTITY.owner.organizationId,
          timezone: "America/Mexico_City",
          epi_week: "iso",
        },
        permissions: [],
      }),
    ),
  ]);
  const body = fixtureBundle(ASSIGNMENT);
  const bundle = new DayBundleService({
    store: new DayStore(local.db),
    now: () => PROJECTION_NOW,
    getCaptureIdentity: () => PROJECTION_IDENTITY,
    transport: () => Promise.resolve({ kind: "bundle", body }),
  });
  await bundle.refresh();
  return {
    ...local,
    body,
    bundle,
    scanner: createScanner(local.db, bundle, { ovitrapCheck: local.service, now }),
  };
}

async function scheduleCheck(local: Awaited<ReturnType<typeof scannerHarness>>, date: string) {
  const point = ASSIGNMENT.points[0];
  assert.ok(point);
  await local.db.runAtomically([
    upsertTask({
      id: `check:${date}`,
      point_id: point.id,
      point_code: point.code,
      courier: PROJECTION_IDENTITY.owner.userId,
      quadrant_id: point.id,
      date,
      action: "check",
      risk: "normal",
      version: "1",
      history: [],
      isCompleted: false,
    }),
  ]);
}

void test("M07 future task warns before any capture write and cancellation preserves local work", async () => {
  const local = await scannerHarness({}, () => new Date("2026-11-30T12:00:00Z"));
  await scheduleCheck(local, "2026-12-02");
  let warning: FutureTaskWarning | null = null;
  const result = await local.scanner.open({
    input: { value: "OV-1", isManual: true },
    eventId: null,
    isCurrent: () => true,
    confirmFuture: (next) => {
      warning = next;
      return Promise.resolve(null);
    },
  });
  // A catalog stored before #391 offers no reasons: the courier may continue without one.
  assert.deepEqual(warning, { taskId: "check:2026-12-02", dueDate: "2026-12-02", reasons: [] });
  assert.deepEqual(result, { cancelled: true });
  assert.equal((await local.store.read()).draft, null);
  assert.deepEqual(await local.db.query("SELECT id FROM outbox_event"), []);
});

void test("M07 continuing a future check keeps the existing capture payload and manual provenance", async () => {
  const local = await scannerHarness({}, () => new Date("2026-11-30T12:00:00Z"));
  await scheduleCheck(local, "2026-12-02");
  const result = await local.scanner.open({
    input: { value: "OV-1", isManual: true },
    eventId: null,
    isCurrent: () => true,
    confirmFuture: () => Promise.resolve(NO_EARLY_REASON),
  });
  assert.deepEqual(result, { route: { name: "ovitrapCapture" } });
  const draft = (await local.store.read()).draft;
  assert.ok(draft);
  assert.equal(draft.manualCapture, true);
  await prepareCheck(local.service);
  await local.service.save(draft.eventId);
  const event = (await local.store.read()).event;
  assert.ok(event);
  assert.equal(event.envelope.manual_capture, true);
  assert.equal(Object.hasOwn(event.envelope.payload, "early_reason_code"), false);
  assert.equal(Object.hasOwn(event.envelope.payload, "early_reason_note"), false);
});

void test("M07 the reason picked on the early warning fills the check payload (#391)", async () => {
  const local = await scannerHarness({}, () => new Date("2026-11-30T12:00:00Z"));
  await scheduleCheck(local, "2026-12-02");
  const other = { code: "other", label_es: "Otro", label_en: "Other", is_other: true };
  await local.db.query(
    "UPDATE kv SET value=json_set(value,'$.catalog.earlyReasons',json(?)) WHERE key='ovitrap_snapshots'",
    [JSON.stringify([{ ...other, requires_photo: false }])],
  );
  let offered: FutureTaskWarning | null = null;
  const result = await local.scanner.open({
    input: { value: "OV-1", isManual: true },
    eventId: null,
    isCurrent: () => true,
    confirmFuture: (next) => {
      offered = next;
      return Promise.resolve({ earlyReasonCode: "other", earlyReasonNote: " Portón cerrado " });
    },
  });
  assert.deepEqual(result, { route: { name: "ovitrapCapture" } });
  assert.deepEqual(
    (offered as FutureTaskWarning | null)?.reasons.map((item) => item.code),
    ["other"],
  );
  const draft = (await local.store.read()).draft;
  assert.ok(draft);
  assert.deepEqual(
    [checkPayload(draft).early_reason_code, checkPayload(draft).early_reason_note],
    ["other", "Portón cerrado"],
  );
});

void test("M07 a pending draft offers the reasons of its own catalog, not the newer download (#391)", async () => {
  const local = await scannerHarness({}, () => new Date("2026-11-30T12:00:00Z"));
  await scheduleCheck(local, "2026-12-02");
  const open = (
    eventId: string | null,
    confirmFuture: NonNullable<Parameters<typeof local.scanner.open>[0]["confirmFuture"]>,
  ) =>
    local.scanner.open({
      input: { value: "OV-1", isManual: true },
      eventId,
      isCurrent: () => true,
      confirmFuture,
    });
  // The draft is created with a catalog that has no early reasons.
  await open(null, () => Promise.resolve(NO_EARLY_REASON));
  const pending = (await local.store.read()).draft;
  assert.ok(pending);
  const item = {
    code: "other",
    label_es: "Otro",
    label_en: "Other",
    is_other: true,
    requires_photo: false,
  };
  await local.db.query(
    "UPDATE kv SET value=json_set(value,'$.catalog.earlyReasons',json(?)) WHERE key='ovitrap_snapshots'",
    [JSON.stringify([item])],
  );
  let offered: FutureTaskWarning | null = null;
  await open(pending.eventId, (next) => {
    offered = next;
    return Promise.resolve(NO_EARLY_REASON);
  });
  assert.deepEqual((offered as FutureTaskWarning | null)?.reasons, []);
});

void test("M07 today's pending task takes precedence over the future check for the same point", async () => {
  const local = await scannerHarness({}, () => new Date("2026-11-30T12:00:00Z"));
  await scheduleCheck(local, "2026-12-02");
  await scheduleCheck(local, "2026-11-30");
  assert.deepEqual(
    await local.scanner.open({
      input: { value: "OV-1", isManual: true },
      eventId: null,
      isCurrent: () => true,
      confirmFuture: () => {
        assert.fail("Today's task must not ask to capture the future one");
      },
    }),
    { route: { name: "ovitrapCapture" } },
  );
});

void test("M07 a warning cannot resume a retired lease or a task whose scheduled date changed", async () => {
  for (const change of ["lease", "schedule"] as const) {
    const local = await scannerHarness({}, () => new Date("2026-11-30T12:00:00Z"));
    await scheduleCheck(local, "2026-12-02");
    let isCurrent = true;
    const result = await local.scanner.open({
      input: { value: "OV-1", isManual: true },
      eventId: null,
      isCurrent: () => isCurrent,
      confirmFuture: async () => {
        if (change === "lease") isCurrent = false;
        else {
          await local.db.query(
            "UPDATE day_assignment SET payload=json_set(payload,'$.date','2026-12-03')",
          );
        }
        return NO_EARLY_REASON;
      },
    });
    assert.deepEqual(result, { error: "unavailable" }, change);
    assert.equal((await local.store.read()).draft, null, change);
  }
});

void test("M07 manual routing commits once before navigation and cold services retry the original UUID", async () => {
  const local = await scannerHarness();
  const session = new ScannerSession();
  const open = () =>
    local.scanner.open({
      input: { value: "OV-1", isManual: true },
      eventId: null,
      isCurrent: () => true,
    });
  assert.deepEqual(await session.run("OV-1", open), { route: { name: "ovitrapCapture" } });
  assert.equal(await session.run("OV-1", open), "duplicate");
  const draft = (await local.store.read()).draft;
  assert.ok(draft);
  assert.equal(draft.manualCapture, true);
  assert.equal(draft.ovitrapId, ASSIGNMENT.ovitraps[0]?.id);
  assert.deepEqual(
    await local.db.query("SELECT id FROM outbox_event"),
    [],
    "routing itself submits no event",
  );
  const restarted = await harness(local);
  assert.equal((await restarted.store.read()).draft?.eventId, draft.eventId);
  await prepareCheck(restarted.service);
  await restarted.service.save(draft.eventId);
  const saved = await restarted.store.read();
  assert.equal(saved.event?.status, "pending");
  const transport = scriptedTransport([answer([accepted(draft.eventId)])]);
  await engineFor(restarted, transport.transport, true).start();
  assert.deepEqual(
    transport.requests.flatMap((request) => request.events.map(({ id }) => id)),
    [draft.eventId],
  );
  assert.equal((await restarted.store.read()).event?.status, "sent");
});

void test("M07 manual code rebinding while GPS waits cannot navigate to a draft for the previous physical identity", async () => {
  let releaseGps: () => void = () => {
    throw new Error("GPS resolver unavailable");
  };
  let notifyStarted: () => void = () => {
    throw new Error("GPS start resolver unavailable");
  };
  const gps = new Promise<null>((resolve) => {
    releaseGps = () => {
      resolve(null);
    };
  });
  const started = new Promise<void>((resolve) => {
    notifyStarted = resolve;
  });
  const local = await scannerHarness({
    gps: {
      locate: () => {
        notifyStarted();
        return gps;
      },
    },
  });
  const pending = local.scanner.open({
    input: { value: "OV-1", isManual: true },
    eventId: null,
    isCurrent: () => true,
  });
  await started;
  const [physical] = local.body.ovitraps;
  assert.ok(physical);
  const replacement = "99999999-9999-4999-8999-999999999999";
  local.body.ovitraps = [{ ...physical, id: replacement, client_uuid: replacement }];
  await local.bundle.refresh(true);
  releaseGps();
  assert.deepEqual(await pending, { error: "unavailable" });
  assert.equal(
    (await local.store.read()).draft?.ovitrapId,
    physical.id,
    "original draft remains recoverable",
  );
});

void test("M07 callbacks retain the clicked draft UUID when a newer capture exists", async () => {
  const local = await scannerHarness();
  const input = { value: "OV-1", isManual: true };
  await local.scanner.open({ input, eventId: null, isCurrent: () => true });
  const first = (await local.store.read()).draft;
  assert.ok(first);
  await prepareCheck(local.service);
  await local.service.save(first.eventId);
  await local.service.startCheck(`wbf:1:ovitrap:${first.ovitrapId}`, false, first.eventId);
  const replacement = (await local.store.read()).draft;
  assert.ok(replacement);
  assert.notEqual(replacement.eventId, first.eventId);
  const bag = ASSIGNMENT.bags[0];
  assert.ok(bag);
  await assert.rejects(
    local.scanner.open({
      input: { value: bag.code, isManual: true },
      eventId: first.eventId,
      isCurrent: () => true,
    }),
  );
  assert.deepEqual((await local.store.read()).draft, replacement);
});

void test("M07 failed durable writes and cancelled continuations cannot return a destination", async () => {
  const local = await scannerHarness();
  const input = { value: "OV-1", isManual: true };
  assert.deepEqual(await local.scanner.open({ input, eventId: null, isCurrent: () => false }), {
    error: "unavailable",
  });
  local.store.begin = () => Promise.reject(new Error("storage full"));
  await assert.rejects(
    local.scanner.open({ input, eventId: null, isCurrent: () => true }),
    /storage full/,
  );
  assert.equal((await local.store.read()).draft, null);
  assert.deepEqual(await local.db.query("SELECT id FROM outbox_event"), []);
});

/**
 * Production shape: the day bundle carries no bags (the bag only exists once the check sends its
 * code) and maps an ovitrap only for tasks that name one.
 */
async function openCheckWithoutBagMappings() {
  const local = await scannerHarness();
  await local.store.publishSnapshots(
    { assignment: { ...ASSIGNMENT, bags: [], ovitraps: [] }, catalog: CATALOG, rules: RULES },
    await local.store.assignmentAuthority(),
  );
  await local.bundle.refresh(true);
  const trap = ASSIGNMENT.ovitraps[0];
  assert.ok(trap);
  await local.scanner.open({
    input: { value: `wbf:1:ovitrap:${trap.id}`, isManual: false },
    eventId: null,
    isCurrent: () => true,
  });
  const eventId = (await local.store.read()).draft?.eventId;
  assert.ok(eventId);
  const enterBag = (value: string, isManual: boolean, id: string | null = eventId) =>
    local.scanner.open({
      input: { value, isManual, expected: "bag" },
      eventId: id,
      isCurrent: () => true,
    });
  return { ...local, eventId, enterBag };
}

void test("M07 bag step binds the typed printed code without a downloaded bag list", async () => {
  const local = await openCheckWithoutBagMappings();
  assert.deepEqual(await local.enterBag(" B-MER-100 ", true), {
    route: { name: "ovitrapCapture" },
  });
  const draft = (await local.store.read()).draft;
  assert.ok(draft);
  assert.equal(draft.bagCode, "B-MER-100");
  assert.equal(draft.bagUuid, null);
  assert.equal(draft.manualCapture, true);
  assert.deepEqual(await local.db.query("SELECT id FROM outbox_event"), []);
});

void test("M07 bag step refuses a malformed typed code and an unmapped camera QR without editing the draft", async () => {
  const local = await openCheckWithoutBagMappings();
  const before = (await local.store.read()).draft;
  assert.deepEqual(await local.enterBag("B 42/x", true), { error: "invalid" });
  assert.deepEqual(
    await local.enterBag("wbf:1:bag:ab7837e0-65ff-4ff2-85ee-6081b7cba859", false),
    { error: "bagCode" },
    "a QR whose human code the phone does not know asks for the printed code",
  );
  assert.deepEqual(
    await local.enterBag(`wbf:1:ovitrap:${ASSIGNMENT.ovitraps[0]?.id ?? ""}`, false),
    { error: "kind" },
  );
  assert.deepEqual((await local.store.read()).draft, before);
});

void test("M07 bag step refuses a bag code already used by a saved capture", async () => {
  const local = await openCheckWithoutBagMappings();
  await prepareCheck(local.service);
  await local.service.save(local.eventId);
  assert.deepEqual(await local.enterBag("B-NEW", true), { error: "unavailable" }, "saved capture");
  const trap = ASSIGNMENT.ovitraps[0];
  assert.ok(trap);
  await local.service.startCheck(`wbf:1:ovitrap:${trap.id}`, false, local.eventId);
  const next = (await local.store.read()).draft;
  assert.ok(next && next.eventId !== local.eventId);
  assert.deepEqual(await local.enterBag("B-TEST", true, next.eventId), { error: "bagUsed" });
  assert.equal((await local.store.read()).draft?.bagCode, "");
});

void test("M07 a scanned assigned bag keeps automatic provenance and explicit human entry marks manual capture", async () => {
  const local = await scannerHarness();
  const trap = ASSIGNMENT.ovitraps[0];
  const bag = ASSIGNMENT.bags[0];
  assert.ok(trap && bag);
  await local.scanner.open({
    input: { value: `wbf:1:ovitrap:${trap.id}`, isManual: false },
    eventId: null,
    isCurrent: () => true,
  });
  const eventId = (await local.store.read()).draft?.eventId;
  assert.ok(eventId);
  const input = { value: `wbf:1:bag:${bag.id}`, isManual: false, expected: "bag" as const };
  const currentBag = { ...bag, code: "B-CURRENT" };
  await local.store.publishSnapshots(
    { assignment: { ...ASSIGNMENT, bags: [currentBag] }, catalog: CATALOG, rules: RULES },
    await local.store.assignmentAuthority(),
  );
  await local.bundle.refresh(true);
  local.service.draftBuffer.edit(eventId, { temperature: "37" });
  assert.deepEqual(await local.scanner.open({ input, eventId, isCurrent: () => true }), {
    route: { name: "ovitrapCapture" },
  });
  assert.equal((await local.store.read()).draft?.bagCode, currentBag.code);
  assert.equal(
    (await local.store.read()).draft?.assignment?.bags[0]?.code,
    bag.code,
    "original capture assignment is retained",
  );
  assert.equal((await local.store.read()).draft?.temperature, "37");
  assert.equal((await local.store.read()).draft?.manualCapture, false);
  await local.scanner.open({
    input: { value: currentBag.code, isManual: true },
    eventId,
    isCurrent: () => true,
  });
  assert.equal((await local.store.read()).draft?.manualCapture, true);
  assert.deepEqual(await local.db.query("SELECT id FROM outbox_event"), []);
});

const BAG_LABEL = { id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", code: "B-0042" };

async function openCheckWithBagPool() {
  const local = await openCheckWithoutBagMappings();
  await new LabelPoolStore(local.db, "bag").save([BAG_LABEL]);
  return local;
}

void test("#372 a scanned pool label fills the code and sends label and code, offline", async () => {
  const local = await openCheckWithBagPool();
  assert.deepEqual(await local.enterBag(`wbf:1:bag:${BAG_LABEL.id.toUpperCase()}`, false), {
    route: { name: "ovitrapCapture" },
  });
  const draft = (await local.store.read()).draft;
  assert.ok(draft);
  assert.equal(draft.bagCode, BAG_LABEL.code);
  assert.equal(draft.bagLabelId, BAG_LABEL.id);
  assert.equal(draft.manualCapture, false);
  const payload = checkPayload({ ...draft, finding: "normal", paddlePresent: true });
  assert.equal(payload.bag_code, BAG_LABEL.code);
  assert.equal(payload.bag_label_id, BAG_LABEL.id);
});

void test("#372 a typed pool code resolves to the same label, normalized, offline", async () => {
  const local = await openCheckWithBagPool();
  for (const typed of ["B-0042", " b-0042 ", "b-0042\n"]) {
    assert.deepEqual(await local.enterBag(typed, true), { route: { name: "ovitrapCapture" } });
    const draft = (await local.store.read()).draft;
    assert.ok(draft);
    assert.equal(draft.bagCode, "B-0042", typed);
    assert.equal(draft.bagLabelId, BAG_LABEL.id, typed);
    assert.equal(draft.manualCapture, true);
  }
});

void test("#372 a typed code outside the pool is accepted and sends the code only", async () => {
  const local = await openCheckWithBagPool();
  await local.enterBag("b-0099", true);
  const draft = (await local.store.read()).draft;
  assert.ok(draft);
  assert.equal(draft.bagCode, "B-0099");
  assert.equal(draft.bagLabelId, null);
  const payload = checkPayload({ ...draft, finding: "normal", paddlePresent: true });
  assert.equal(payload.bag_code, "B-0099");
  assert.equal("bag_label_id" in payload, false);
});

void test("#372 a scanned uuid outside the pool asks for the printed code and edits nothing", async () => {
  const local = await openCheckWithBagPool();
  const before = (await local.store.read()).draft;
  assert.deepEqual(await local.enterBag("wbf:1:bag:ab7837e0-65ff-4ff2-85ee-6081b7cba859", false), {
    error: "bagCode",
  });
  assert.deepEqual((await local.store.read()).draft, before);
});

void test("#372 retyping a free code after a pool label drops the label id", async () => {
  const local = await openCheckWithBagPool();
  await local.enterBag("B-0042", true);
  await local.enterBag("B-FREE-1", true);
  const draft = (await local.store.read()).draft;
  assert.ok(draft);
  assert.equal(draft.bagLabelId, null);
  assert.equal(draft.bagCode, "B-FREE-1");
});
