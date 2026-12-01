import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";
import type { Schemas } from "@wolbachia/api-client";
import { setStatement } from "../src/db/kv-store.ts";
import { OutboxWriteError } from "../src/outbox/outbox-repository.ts";
import { IncidentError } from "../src/features/incidents/domain.ts";
import type { IncidentRemote } from "../src/features/incidents/remote.ts";
import { IncidentService } from "../src/features/incidents/service.ts";
import { readIncidentShift } from "../src/features/incidents/shift.ts";
import { IncidentStore } from "../src/features/incidents/store.ts";
import { outcomeView } from "../src/features/motorcycle-change/change-status.ts";
import {
  changeEvent,
  isBelowLast,
  saveIssue,
  stepIssue,
  stepsFor,
} from "../src/features/motorcycle-change/domain.ts";
import type { ChangeDraft } from "../src/features/motorcycle-change/domain.ts";
import { ChangeError, MotorcycleChangeService } from "../src/features/motorcycle-change/service.ts";
import { MotorcycleChangeStore } from "../src/features/motorcycle-change/store.ts";
import { readCatalogSnapshot } from "../src/features/shift-open/catalog-snapshot.ts";
import type { ChecklistCatalog } from "../src/features/shift-open/domain.ts";
import { UNAVAILABLE_MAP } from "../src/features/shift-open/domain.ts";
import { ShiftOpenService } from "../src/features/shift-open/service.ts";
import { ShiftOpenStore } from "../src/features/shift-open/store.ts";
import { captureShiftId } from "../src/features/ovitrap-check/shift-authorization.ts";
import { isBelowUseStart } from "../src/features/shift-close/close-odometer.ts";
import { runSyncPass } from "../src/sync/sync-pass.ts";
import type { SyncBatchRequest, SyncCallResult } from "../src/sync/sync-transport.ts";
import { attachmentSyncHooks } from "../src/attachments/sync-hooks.ts";
import { NOW } from "./support/attachment-fixtures.ts";
import { PROJECTION_IDENTITY } from "./support/lifecycle-projection-fixtures.ts";
import { receiptHarness, receiptId, RECEIPT_PROFILE } from "./support/m-05-fixtures.ts";
import { answer } from "./support/scripted-transport.ts";

const OLD = { id: receiptId(901), code: "M-03", plate: "AAA-1", isBlocked: false };
const NEW = { id: receiptId(902), code: "M-04", plate: "BBB-2", isBlocked: false };
const BLOCKED = { id: receiptId(903), code: "M-05", plate: "CCC-3", isBlocked: true };
const ITEM = {
  code: "brakes",
  label_es: "Frenos",
  label_en: "Brakes",
  is_other: false,
  requires_photo: false,
};
const CATALOG: ChecklistCatalog = {
  version: "catalog-v1",
  items: [ITEM],
  motorcycles: [OLD, NEW, BLOCKED],
  blockedMotorcycles: ["M-05"],
  changeReasons: [
    {
      code: "breakdown",
      label_es: "Avería",
      label_en: "Breakdown",
      is_other: false,
      requires_photo: false,
    },
    {
      code: "flat_tire",
      label_es: "Ponchadura",
      label_en: "Flat tire",
      is_other: false,
      requires_photo: false,
    },
    { code: "other", label_es: "Otro", label_en: "Other", is_other: true, requires_photo: false },
  ],
};
const PROFILE = {
  ...RECEIPT_PROFILE,
  permissions: [...RECEIPT_PROFILE.permissions, "incident.create", "incident.read"],
};
const INCIDENT_TYPE: Schemas["IncidentType"] = {
  id: receiptId(701),
  current_version_id: receiptId(702),
  revision: 1,
  code: "breakdown",
  label: "Breakdown",
  icon: "alert",
  is_other: false,
  is_active: true,
  severity: "high",
  supervisor: null,
  coordinator: null,
  terminal: receiptId(703),
  supervisor_display: null,
  coordinator_display: null,
  terminal_display: null,
  supervisor_sla_seconds: 120,
  coordinator_sla_seconds: 120,
  report_evidence_min: 0,
  close_evidence_min: 0,
  blocker_kinds: [],
};

type Harness = Awaited<ReturnType<typeof receiptHarness>>;
type Journal = Pick<Harness, "db" | "engine" | "attachments" | "bundle" | "outbox" | "kv">;
/** The real shift opening, incident and change services over one journal, as the app composes them. */
function stack(journal: Journal) {
  let sequence = 5000;
  const clock = { t: NOW.getTime() };
  const now = () => new Date(clock.t);
  const uuid = () => receiptId(sequence++);
  const shiftStore = new ShiftOpenStore(journal.db);
  const shiftOpen = new ShiftOpenService({
    store: shiftStore,
    engine: journal.engine,
    now,
    uuid,
    maps: { prepare: () => Promise.resolve(UNAVAILABLE_MAP) },
    photos: { capture: () => Promise.resolve({ status: "unavailable" }) },
  });
  const remote = {
    readTypes: () => Promise.resolve([INCIDENT_TYPE]),
    readReported: (): Promise<Schemas["ReportedIncident"][]> => Promise.resolve([]),
    readSupportContact: () => Promise.resolve(null),
  } satisfies IncidentRemote;
  const incidents = new IncidentService({
    ...journal,
    store: new IncidentStore(journal.db),
    current: journal.attachments.session.deps.current,
    canCapture: () => true,
    shift: () => readIncidentShift(shiftOpen),
    photo: { capture: () => Promise.reject(new Error("no camera")) },
    lastGps: () => Promise.resolve(null),
    remote,
    dialer: { open: () => Promise.resolve() },
    uuid,
    now,
  });
  const change = new MotorcycleChangeService({
    store: new MotorcycleChangeStore(journal.db),
    shiftStore,
    shiftOpen,
    incidents,
    engine: journal.engine,
    now,
    uuid,
  });
  return { journal, shiftStore, shiftOpen, incidents, change, clock };
}
type Stack = Awaited<ReturnType<typeof environment>>;

async function environment(t: TestContext) {
  const journal = await receiptHarness(t);
  await journal.db.runAtomically([setStatement("session_profile", JSON.stringify(PROFILE))]);
  return { ...stack(journal), harness: journal };
}
/** Opens a shift on M-03 (12480 km) with the sync disabled: everything stays on the phone. */
async function openShift(s: Stack): Promise<string> {
  await s.shiftStore.saveCatalog(CATALOG);
  await s.shiftStore.saveRules({ version: "rules-v1" });
  await s.shiftOpen.start();
  await s.shiftOpen.update({ motorcycle_code: "M-03", step: "checklist" });
  await s.shiftOpen.update({
    checks: [{ item: "brakes", result: "ok" }],
    odometer_km: "12480",
    step: "maps",
  });
  const opened = await s.shiftOpen.open();
  assert.equal(opened.gate, null);
  return opened.draft?.clientShiftId ?? "";
}
async function fillChange(s: Stack, reason: string, extra: Partial<ChangeDraft> = {}) {
  await s.change.start();
  await s.change.update({
    reasonCode: reason,
    reportIncident: reason === "breakdown",
    toCode: "M-04",
    fromOdometer: "12520",
    toOdometer: "5000",
    checks: [{ item: "brakes", result: "ok" }],
    step: "checklist",
    ...extra,
  });
}
async function outboxTypes(s: Stack): Promise<string[]> {
  const rows = await s.journal.db.query("SELECT type FROM outbox_event ORDER BY seq");
  return rows.map((row) => String(row.type));
}

const DRAFT: ChangeDraft = {
  shiftId: receiptId(1),
  changeEventId: receiptId(2),
  startedAt: NOW.toISOString(),
  fromCode: "M-03",
  reasonCode: "flat_tire",
  note: "",
  toCode: "M-04",
  fromOdometer: "12520",
  toOdometer: "5000",
  checks: [{ item: "brakes", result: "ok" }],
  reportIncident: false,
  step: "checklist",
};
const INPUT = { draft: DRAFT, catalog: CATALOG, current: "M-03", startKm: 12480 };

void test("a complete draft passes; other without a note, the same motorcycle and a lower final odometer each block with their own reason", () => {
  assert.equal(saveIssue(INPUT), null);
  assert.equal(
    stepIssue("reason", { ...INPUT, draft: { ...DRAFT, reasonCode: "other", note: "  " } }),
    "note",
  );
  assert.equal(
    stepIssue("reason", { ...INPUT, draft: { ...DRAFT, reasonCode: "other", note: "Rear axle" } }),
    null,
  );
  assert.equal(stepIssue("reason", { ...INPUT, draft: { ...DRAFT, reasonCode: "x" } }), "reason");
  assert.equal(
    stepIssue("motorcycle", { ...INPUT, draft: { ...DRAFT, toCode: "M-03" } }),
    "sameMotorcycle",
  );
  assert.equal(
    stepIssue("motorcycle", { ...INPUT, draft: { ...DRAFT, toCode: "M-05" } }),
    "motorcycleBlocked",
  );
  assert.equal(
    stepIssue("odometer", { ...INPUT, draft: { ...DRAFT, fromOdometer: "12479" } }),
    "fromOdometerLow",
  );
  assert.equal(
    stepIssue("odometer", { ...INPUT, draft: { ...DRAFT, fromOdometer: "12480" } }),
    null,
  );
  assert.equal(
    stepIssue("odometer", { ...INPUT, draft: { ...DRAFT, toOdometer: "" } }),
    "toOdometer",
  );
  assert.equal(stepIssue("checklist", { ...INPUT, draft: { ...DRAFT, checks: [] } }), "checklist");
  assert.equal(
    stepIssue("checklist", {
      ...INPUT,
      draft: { ...DRAFT, checks: [{ item: "brakes", result: "severe" }] },
    }),
    "checklistNote",
  );
  assert.equal(isBelowLast(DRAFT, 5001), true);
  assert.equal(isBelowLast(DRAFT, 5000), false);
  assert.deepEqual(stepsFor(DRAFT).at(-1), "checklist");
  assert.deepEqual(stepsFor({ reasonCode: "breakdown" }).at(-1), "incident");
});

void test("the event payload is exactly the backend serializer (docs/sync.md example)", () => {
  const event = changeEvent({
    draft: { ...DRAFT, note: " Rear tire punctured " },
    catalog: CATALOG,
    rulesVersion: "rules-v1",
    deviceTime: NOW.toISOString(),
  });
  assert.equal(event.type, "shift.motorcycle_change");
  assert.equal(event.schema_version, 1);
  assert.equal(event.shift_id, DRAFT.shiftId);
  assert.equal(event.id, DRAFT.changeEventId);
  assert.deepEqual(event.payload, {
    from_motorcycle_code: "M-03",
    from_odometer_km: 12520,
    to_motorcycle_code: "M-04",
    to_odometer_km: 5000,
    reason_code: "flat_tire",
    note: "Rear tire punctured",
    to_checks: [{ item: "brakes", result: "ok" }],
  });
  const withoutNote = changeEvent({
    draft: DRAFT,
    catalog: CATALOG,
    rulesVersion: "r",
    deviceTime: NOW.toISOString(),
  });
  assert.equal("note" in withoutNote.payload, false);
});

void test("the downloaded snapshot supplies the reasons and the motorcycle ids; none is hard-coded", () => {
  const catalog = readCatalogSnapshot({
    version: "v9",
    catalogs: [
      {
        slug: "motorcycle-change-reason",
        items: [
          {
            code: "breakdown",
            label_es: "A",
            label_en: "B",
            is_other: false,
            requires_photo: false,
          },
          { code: "other", label_es: "C", label_en: "D", is_other: true, requires_photo: false },
        ],
      },
    ],
    motorcycles: [{ id: receiptId(1), code: "M-03", plate: "A", is_blocked: false }],
  });
  assert.deepEqual(
    catalog.changeReasons?.map((reason) => [reason.code, reason.is_other]),
    [
      ["breakdown", false],
      ["other", true],
    ],
  );
  assert.equal(catalog.motorcycles?.[0]?.id, receiptId(1));
});

void test("a change is saved offline with its client UUID, never twice, and the draft is consumed", async (t) => {
  const s = await environment(t);
  const shiftId = await openShift(s);
  await fillChange(s, "flat_tire", { note: "Rear tire" });
  const draftId = (await s.change.read()).draft?.changeEventId;
  assert.ok(draftId);
  await s.change.save();
  const [row] = await s.journal.db.query(
    "SELECT id, shift_id, local_status, device_time FROM outbox_event WHERE type='shift.motorcycle_change'",
  );
  assert.ok(row);
  assert.equal(row.id, draftId);
  assert.equal(row.shift_id, shiftId);
  assert.equal(row.local_status, "pending");
  assert.equal(row.device_time, NOW.toISOString());
  assert.equal((await s.change.read()).draft, null);
  await assert.rejects(s.change.save(), ChangeError);
  assert.deepEqual(await outboxTypes(s), ["shift.open", "shift.motorcycle_change"]);
});

void test("a draft survives a restart mid-way and keeps its UUID", async (t) => {
  const s = await environment(t);
  await openShift(s);
  await s.change.start();
  await s.change.update({ reasonCode: "other", note: "Chain snapped", step: "motorcycle" });
  await s.change.update({ toCode: "M-04", fromOdometer: "12500" });
  const before = (await s.change.read()).draft;
  assert.ok(before);
  const restarted = stack(await s.harness.reopen());
  const after = (await restarted.change.read()).draft;
  assert.deepEqual(after, before);
  assert.equal((await restarted.change.start()).draft?.changeEventId, before.changeEventId);
});

void test("nothing starts or saves without an open shift, and an invalid draft saves nothing", async (t) => {
  const s = await environment(t);
  await assert.rejects(s.change.start(), ChangeError);
  await openShift(s);
  await fillChange(s, "flat_tire", { fromOdometer: "100" });
  await assert.rejects(
    s.change.save(),
    (error: unknown) =>
      error instanceof ChangeError && error.code === "invalid" && error.issue === "fromOdometerLow",
  );
  assert.deepEqual(await outboxTypes(s), ["shift.open"]);
});

void test("a draft pinned to an older motorcycle is replaced, so a stale change is never sent", async (t) => {
  const s = await environment(t);
  await openShift(s);
  await fillChange(s, "flat_tire");
  const first = (await s.change.read()).draft;
  await s.change.save();
  const second = await s.change.start();
  assert.equal(second.current, "M-04");
  assert.equal(second.draft?.fromCode, "M-04");
  assert.notEqual(second.draft.changeEventId, first?.changeEventId);
});

void test("after the change the shift, fuel baseline and last odometers belong to the new motorcycle", async (t) => {
  const s = await environment(t);
  await openShift(s);
  assert.equal((await s.shiftOpen.read()).currentMotorcycle, "M-03");
  await fillChange(s, "flat_tire");
  await s.change.save();
  const snapshot = await s.shiftOpen.read();
  assert.equal(snapshot.currentMotorcycle, "M-04");
  assert.equal(snapshot.currentStartKm, 5000);
  assert.equal(await s.shiftStore.lastOdometer("M-04"), 5000);
  assert.equal(await s.shiftStore.lastOdometer("M-03"), 12520);
  // A close on this shift counts for the motorcycle in use when it is saved.
  await s.journal.db.runAtomically([
    {
      sql: `INSERT INTO outbox_event (id, type, schema_version, device_time, payload, shift_id, gps,
        rules_version, catalog_version, manual_capture, voids_event_id, updated_at)
        VALUES (?, 'shift.close', 1, ?, ?, ?, NULL, 'r', 'c', 1, NULL, ?)`,
      params: [
        receiptId(6001),
        NOW.toISOString(),
        JSON.stringify({ odometer_km: 5300 }),
        snapshot.draft?.clientShiftId ?? "",
        NOW.toISOString(),
      ],
    },
  ]);
  assert.equal(await s.shiftStore.lastOdometer("M-04"), 5300);
  assert.equal(await s.shiftStore.lastOdometer("M-03"), 12520);
});

/** Answers each event of a batch by its type, like the server's independent per-event verdicts. */
function verdicts(by: Readonly<Record<string, [string, string]>>) {
  const seen: string[] = [];
  const transport = (request: SyncBatchRequest): Promise<SyncCallResult> => {
    seen.push(...request.events.map((event) => event.type));
    return Promise.resolve(
      answer(
        request.events.map((event) => {
          const [status, code] = by[event.type] ?? ["accepted", "accepted"];
          return { id: event.id, status, code, params: {} } as never;
        }),
      ),
    );
  };
  return { transport, seen };
}
async function syncAll(
  s: Stack,
  transport: (request: SyncBatchRequest) => Promise<SyncCallResult>,
) {
  const deps = {
    outbox: s.journal.outbox,
    kv: s.journal.kv,
    attachments: attachmentSyncHooks(s.journal.attachments),
    deviceId: PROJECTION_IDENTITY.owner.deviceId,
    now: () => NOW,
    transport,
  };
  // Pass 1 sends the opening; the change and the report wait for it, so a second pass sends them.
  await runSyncPass(deps, { batchSize: 50 });
  await runSyncPass(deps, { batchSize: 50 });
}
async function breakdown(s: Stack, description = "Engine died") {
  await s.incidents.refresh();
  await s.incidents.begin("report");
  const id = (await s.incidents.read()).draft?.eventId;
  assert.ok(id);
  await s.incidents.edit("type", INCIDENT_TYPE.current_version_id, id);
  await s.incidents.edit("description", description, id);
  await fillChange(s, "breakdown");
  return id;
}

void test("a breakdown stores the change and the report in one transaction, report right below the change, with resource_ref to the old motorcycle", async (t) => {
  const s = await environment(t);
  const shiftId = await openShift(s);
  const incidentId = await breakdown(s);
  const changeId = (await s.change.read()).draft?.changeEventId;
  await s.change.save(incidentId);
  assert.deepEqual(await outboxTypes(s), [
    "shift.open",
    "incident.report",
    "shift.motorcycle_change",
  ]);
  const [report] = await s.journal.db.query(
    "SELECT id, shift_id, payload FROM outbox_event WHERE type='incident.report'",
  );
  assert.equal(report?.id, incidentId);
  assert.equal(report.shift_id, shiftId);
  const payload = JSON.parse(String(report.payload)) as Record<string, unknown>;
  assert.deepEqual(payload.resource_ref, { kind: "motorcycle", id: OLD.id });
  assert.equal(payload.type_id, INCIDENT_TYPE.current_version_id);
  assert.equal((await s.change.read()).draft, null);
  const state = await s.change.read();
  assert.equal(state.change?.envelope.id, changeId);
  assert.equal(state.incident?.envelope.id, incidentId);
});

void test("an incomplete report stores neither event: the pair is atomic", async (t) => {
  const s = await environment(t);
  await openShift(s);
  const incidentId = await breakdown(s, "  ");
  await assert.rejects(s.change.save(incidentId), IncidentError);
  assert.deepEqual(await outboxTypes(s), ["shift.open"]);
  assert.notEqual((await s.change.read()).draft, null);
});

void test("a failed local write stores neither event of a breakdown", async (t) => {
  const s = await environment(t);
  await openShift(s);
  const incidentId = await breakdown(s);
  s.harness.failSave();
  await assert.rejects(s.change.save(incidentId), OutboxWriteError);
  assert.deepEqual(await outboxTypes(s), ["shift.open"]);
  assert.notEqual((await s.change.read()).draft, null);
});

void test("a breakdown can go without the report; the change is saved alone", async (t) => {
  const s = await environment(t);
  await openShift(s);
  await fillChange(s, "breakdown", { reportIncident: false });
  await s.change.save();
  assert.deepEqual(await outboxTypes(s), ["shift.open", "shift.motorcycle_change"]);
});

void test("each event keeps its own result: the change in review and the report received, then the change rejected", async (t) => {
  const s = await environment(t);
  await openShift(s);
  const incidentId = await breakdown(s);
  await s.change.save(incidentId);
  const first = verdicts({ "shift.motorcycle_change": ["in_review", "odometer_decreased"] });
  await syncAll(s, first.transport);
  assert.deepEqual(first.seen, ["shift.open", "incident.report", "shift.motorcycle_change"]);
  const reviewed = await s.change.read();
  assert.equal(reviewed.change?.status, "in_review");
  assert.equal(reviewed.incident?.status, "sent");
  assert.equal((await s.shiftOpen.read()).currentMotorcycle, "M-04");
  const change = reviewed.change;
  assert.ok(change);
  assert.deepEqual(outcomeView(change, "change"), {
    tone: "warning",
    messageKey: "motoChange.status.inReview",
    detailKey: "sync.result.odometerDecreased",
  });
});

void test("a rejected change returns the shift to the old motorcycle while an accepted report stays received", async (t) => {
  const s = await environment(t);
  await openShift(s);
  const incidentId = await breakdown(s);
  await s.change.save(incidentId);
  const run = verdicts({ "shift.motorcycle_change": ["rejected", "motorcycle_blocked"] });
  await syncAll(s, run.transport);
  const state = await s.change.read();
  assert.equal(state.change?.status, "rejected");
  assert.equal(state.incident?.status, "sent");
  assert.equal((await s.shiftOpen.read()).currentMotorcycle, "M-03");
  assert.equal((await s.shiftOpen.read()).currentStartKm, 12480);
  assert.equal(await s.shiftStore.lastOdometer("M-04"), null);
  const change = state.change;
  assert.ok(change);
  const view = outcomeView(change, "change");
  assert.equal(view.messageKey, "motoChange.status.rejected");
  assert.equal(view.detailKey, "sync.result.motorcycleBlocked");
  assert.equal(outcomeView(change, "incident").messageKey, "motoChange.status.rejectedIncident");
  // The courier can try again from the old motorcycle.
  assert.equal((await s.change.start()).draft?.fromCode, "M-03");
});

void test("the report may be rejected without touching an accepted change", async (t) => {
  const s = await environment(t);
  await openShift(s);
  const incidentId = await breakdown(s);
  await s.change.save(incidentId);
  const run = verdicts({ "incident.report": ["rejected", "invalid_payload"] });
  await syncAll(s, run.transport);
  const state = await s.change.read();
  assert.equal(state.change?.status, "sent");
  assert.equal(state.incident?.status, "rejected");
  assert.equal((await s.shiftOpen.read()).currentMotorcycle, "M-04");
});

void test("neither event is sent before the opening is settled", async (t) => {
  const s = await environment(t);
  await openShift(s);
  await fillChange(s, "flat_tire");
  await s.change.save();
  const selection = await s.journal.attachments.session.selection();
  const claimed = await s.journal.outbox.claimPending(50, selection);
  assert.deepEqual(
    claimed.map((event) => event.envelope.type),
    ["shift.open"],
  );
});

async function insertClose(s: Stack, shiftId: string, odometer: number) {
  await s.journal.db.runAtomically([
    {
      sql: `INSERT INTO outbox_event (id, type, schema_version, device_time, payload, shift_id, gps,
        rules_version, catalog_version, manual_capture, voids_event_id, updated_at)
        VALUES (?, 'shift.close', 1, ?, ?, ?, NULL, 'r', 'c', 1, NULL, ?)`,
      params: [
        receiptId(6100),
        NOW.toISOString(),
        JSON.stringify({ odometer_km: odometer }),
        shiftId,
        NOW.toISOString(),
      ],
    },
  ]);
}
async function claimTypes(s: Stack): Promise<string[]> {
  const selection = await s.journal.attachments.session.selection();
  const claimed = await s.journal.outbox.claimPending(50, selection);
  return claimed.map((event) => event.envelope.type);
}
async function setStatus(s: Stack, type: string, status: string) {
  await s.journal.db.runAtomically([
    { sql: "UPDATE outbox_event SET local_status=? WHERE type=?", params: [status, type] },
  ]);
}

void test("a later block of the old motorcycle or a new catalog version does not take capture from the shift", async (t) => {
  const s = await environment(t);
  const shiftId = await openShift(s);
  await fillChange(s, "flat_tire");
  await s.change.save();
  await s.shiftStore.saveCatalog({
    ...CATALOG,
    version: "v2",
    motorcycles: [{ ...OLD, isBlocked: true }, NEW],
    blockedMotorcycles: ["M-03"],
  });
  const snapshot = await s.shiftOpen.read();
  assert.equal(snapshot.gate, null);
  assert.equal(captureShiftId(snapshot), shiftId);
  assert.equal((await s.change.read()).canChange, true);
});

void test("a severe check on the replacement blocks capture like the opening, and the courier can change again", async (t) => {
  const s = await environment(t);
  const shiftId = await openShift(s);
  await fillChange(s, "flat_tire", {
    checks: [{ item: "brakes", result: "severe", note: "Cracked" }],
  });
  await s.change.save();
  const blocked = await s.shiftOpen.read();
  assert.equal(blocked.gate, "severe");
  assert.equal(captureShiftId(blocked), "");
  assert.equal((await s.change.read()).canChange, true);
  await fillChange(s, "flat_tire", { toCode: "M-03", fromOdometer: "5100", toOdometer: "12600" });
  await s.change.save();
  const cleared = await s.shiftOpen.read();
  assert.equal(cleared.gate, null);
  assert.equal(captureShiftId(cleared), shiftId);
});

void test("a severe_check answer for the change blocks capture", async (t) => {
  const s = await environment(t);
  await openShift(s);
  await fillChange(s, "flat_tire");
  await s.change.save();
  const run = verdicts({ "shift.motorcycle_change": ["in_review", "severe_check"] });
  await syncAll(s, run.transport);
  assert.equal((await s.shiftOpen.read()).gate, "severe");
});

void test("the closing odometer is compared with where the motorcycle in use started, in both directions", async (t) => {
  const s = await environment(t);
  await openShift(s);
  const before = (await s.shiftOpen.read()).currentStartKm;
  assert.equal(isBelowUseStart("6000", before), true);
  assert.equal(isBelowUseStart("", before), false);
  await fillChange(s, "flat_tire");
  await s.change.save();
  const after = (await s.shiftOpen.read()).currentStartKm;
  assert.equal(after, 5000);
  assert.equal(isBelowUseStart("6000", after), false);
  assert.equal(isBelowUseStart("4999", after), true);
});

void test("an older unsent report is refused for this breakdown; once sent, the change carries a new report dated after its start", async (t) => {
  const s = await environment(t);
  await openShift(s);
  await s.incidents.refresh();
  await s.incidents.begin("report");
  const stale = (await s.incidents.read()).draft?.eventId;
  assert.ok(stale);
  await s.incidents.edit("type", INCIDENT_TYPE.current_version_id, stale);
  await s.incidents.edit("description", "Old unsent report", stale);
  s.clock.t += 60_000;
  await fillChange(s, "breakdown");
  const startedAt = (await s.change.read()).draft?.startedAt;
  assert.ok(startedAt);
  await assert.rejects(s.change.save(stale), IncidentError);
  assert.deepEqual(await outboxTypes(s), ["shift.open"]);
  await s.incidents.save(stale);
  await s.incidents.begin("report");
  const fresh = (await s.incidents.read()).draft?.eventId;
  assert.ok(fresh);
  assert.notEqual(fresh, stale);
  await s.incidents.edit("type", INCIDENT_TYPE.current_version_id, fresh);
  await s.incidents.edit("description", "Engine died", fresh);
  await s.change.save(fresh);
  const [report] = await s.journal.db.query(
    "SELECT id, device_time FROM outbox_event WHERE type='incident.report' AND id=?",
    [fresh],
  );
  assert.ok(report);
  assert.ok(String(report.device_time) >= startedAt);
});

void test("a breakdown with its report chosen but no report draft is refused, and a long note blocks", async (t) => {
  const s = await environment(t);
  await openShift(s);
  await fillChange(s, "breakdown");
  await assert.rejects(
    s.change.save(),
    (error: unknown) => error instanceof ChangeError && error.code === "invalid",
  );
  assert.deepEqual(await outboxTypes(s), ["shift.open"]);
  const long = { ...DRAFT, note: "x".repeat(501) };
  assert.equal(stepIssue("reason", { ...INPUT, draft: long }), "noteLong");
  const limit = { ...DRAFT, note: "x".repeat(500) };
  assert.equal(stepIssue("reason", { ...INPUT, draft: limit }), null);
});

for (const status of ["in_review", "rejected"]) {
  void test("a pending change holds the close; once " + status + " the close goes", async (t) => {
    const s = await environment(t);
    const shiftId = await openShift(s);
    await fillChange(s, "flat_tire");
    await s.change.save();
    await setStatus(s, "shift.open", "sent");
    await insertClose(s, shiftId, 5300);
    assert.deepEqual(await claimTypes(s), ["shift.motorcycle_change"]);
    await setStatus(s, "shift.motorcycle_change", status);
    assert.deepEqual(await claimTypes(s), ["shift.close"]);
  });
}
