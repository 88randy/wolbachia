import assert from "node:assert/strict";
import { test } from "node:test";
import {
  calendarMapPoints,
  hasWorkedMapPoints,
  isMapDayKept,
} from "../src/features/calendar/calendar-map-points.ts";
import { buildCalendar } from "../src/features/calendar/domain.ts";
import type { CalendarView } from "../src/features/calendar/service.ts";
import type { HistoryEntry, HistoryMapPoint } from "../src/features/history/domain.ts";
import { withMapDueDates } from "../src/features/history/map-facts.ts";
import type { AssignedTask } from "../src/features/day/types.ts";
import { readHistory } from "../src/features/history/store.ts";
import { DayStore } from "../src/features/day/store.ts";
import { DayBundleService } from "../src/features/day/bundle-service.ts";
import { OutboxRepository } from "../src/outbox/outbox-repository.ts";
import { createTranslate } from "../src/i18n/translate.ts";
import { makeEnvelope } from "./support/factories.ts";
import { openTestDatabase } from "./support/sqlite-executor.ts";
import { CONTRACT_IDS as ID, REVIEW_HISTORY } from "./support/lifecycle-contract-fixtures.ts";
import {
  PROJECTION_IDENTITY,
  PROJECTION_NOW,
  projectionBundle,
} from "./support/lifecycle-projection-fixtures.ts";

const TODAY = "2026-11-06";
const MAP_POINT: HistoryMapPoint = {
  pointId: "point",
  code: "OV-1",
  lat: 19,
  lng: -99,
  action: "check",
  dueDate: "2026-11-02",
  ovitrapCode: "OT-1",
  captureTime: "2026-11-06T00:30:00Z",
};
const entry = (patch: Partial<HistoryEntry> = {}): HistoryEntry => ({
  id: "capture",
  kind: "ovitrap.check",
  sourceId: "capture",
  shiftId: null,
  time: "2026-11-06T00:30:00Z",
  codes: ["OV-1"],
  status: "pending",
  reason: null,
  author: "courier",
  voidsId: null,
  isServerDecision: false,
  observation: { es: "Normal", en: "Normal" },
  mapPoint: MAP_POINT,
  ...patch,
});
const view = (entries: readonly HistoryEntry[]): CalendarView => ({
  ...buildCalendar({
    entries,
    unscoped: [],
    tasks: [],
    timeZone: "America/Merida",
    epiWeek: "iso",
    today: TODAY,
  }),
  isHistoryAvailable: true,
  identityKey: "owner-session",
  timeZone: "America/Merida",
  today: TODAY,
  workedEntries: entries,
});
const points = (current: CalendarView, date = "2026-11-05") =>
  calendarMapPoints({ view: current, date, locale: "en", t: createTranslate("en") });

void test("P33b uses original local capture day, latest result per action and separate actions at one point", () => {
  const original = entry(),
    later = entry({
      id: "later",
      status: "in_review",
      mapPoint: {
        ...MAP_POINT,
        captureTime: "2026-11-06T01:00:00Z",
      },
    });
  const remove = entry({
    id: "remove",
    status: "sent",
    mapPoint: { ...MAP_POINT, action: "remove" },
  });
  const result = points(view([original, later, remove]));
  assert.deepEqual(
    result.map((point) => [point.id, point.status]),
    [
      ["later", "inReview"],
      ["remove", "sent"],
    ],
  );
  const [checked, removed] = result;
  assert.ok(checked);
  assert.ok(removed);
  assert.equal(checked.lastCaptureTime, "2026-11-06T01:00:00Z");
  assert.equal(checked.dueDate, "2026-11-02");
  assert.equal(checked.ovitrapCode, "OT-1");
  assert.notEqual(checked.actionIcon, removed.actionIcon);
  assert.equal(removed.isStartable, false);
  assert.equal(points(view([original]), TODAY).length, 0);
  assert.equal(
    hasWorkedMapPoints(view([original]), "2026-11-05"),
    true,
    "no track is required to open the day map",
  );
});

void test("P33b distinguishes a retained empty day, unkept day and unavailable scoped history", () => {
  const current = view([]);
  assert.equal(isMapDayKept(current, "2026-10-08"), true);
  assert.equal(isMapDayKept(current, "2026-10-07"), false);
  assert.equal(isMapDayKept(current, "2026-11-07"), false);
  assert.deepEqual(points(current), []);
  assert.deepEqual(points({ ...view([entry()]), isHistoryAvailable: false }), []);
  assert.equal(
    hasWorkedMapPoints({ ...view([entry()]), isHistoryAvailable: false }, "2026-11-05"),
    false,
  );
});

void test("P33b local void hides the original immediately, while a rejected void restores it", () => {
  const original = entry(),
    pendingVoid = entry({ id: "void", kind: "record.void", voidsId: original.id, mapPoint: null });
  assert.equal(points(view([original, pendingVoid])).length, 0);
  assert.equal(points(view([original, { ...pendingVoid, status: "in_review" }])).length, 0);
  assert.equal(points(view([original, { ...pendingVoid, status: "rejected" }])).length, 1);
  assert.equal(points(view([original, { ...pendingVoid, status: "sent" }])).length, 0);
  assert.equal(points(view([{ ...original, status: "voided" }])).length, 0);
});

void test("P33b card includes straight-line distance only when a current foreground fix is known", () => {
  const input = {
    view: view([entry()]),
    date: "2026-11-05",
    locale: "en" as const,
    t: createTranslate("en"),
  };
  assert.equal(calendarMapPoints(input)[0]?.distanceM, null);
  assert.equal(calendarMapPoints({ ...input, fix: { lat: 19, lng: -99 } })[0]?.distanceM, 0);
});

void test("P33b leaves a missing capture result unavailable instead of repeating delivery status", () => {
  const [point] = points(view([entry({ observation: null, status: "sent" })]));
  assert.equal(point?.lastCaptureResult, null);
});

void test("P33b scoped SQLite history retains original point facts and folded final receipt without event-GPS fallback", async (t) => {
  const local = await openTestDatabase(":memory:");
  t.after(local.close);
  const outbox = new OutboxRepository(local.executor, () => PROJECTION_NOW);
  const original = makeEnvelope({
    id: ID.source,
    type: "ovitrap.check",
    device_time: "2026-11-06T00:30:00Z",
    payload: { sampling_point_id: ID.point },
    gps: { lat: 0, lng: 0, accuracy_m: 10 },
  });
  await outbox.enqueue(original);
  const body = { ...projectionBundle(), history: [REVIEW_HISTORY] };
  const bundle = new DayBundleService({
    store: new DayStore(local.executor),
    now: () => PROJECTION_NOW,
    getCaptureIdentity: () => PROJECTION_IDENTITY,
    transport: () => Promise.resolve({ kind: "bundle", body }),
  });
  await bundle.refresh();
  const history = await readHistory(local.executor, PROJECTION_IDENTITY, "courier");
  const capture = history.entries.find((row) => row.id === original.id);
  assert.ok(capture);
  assert.equal(capture.status, "reviewed");
  assert.deepEqual(capture.mapPoint, {
    pointId: ID.point,
    code: "OV-138",
    lat: 19,
    lng: -99,
    action: "check",
    dueDate: null,
    ovitrapCode: null,
    captureTime: original.device_time,
  });
  assert.equal(points(view(history.entries))[0]?.status, "sent");
  body.capture_context.grants = [];
  await bundle.refresh(true);
  assert.deepEqual((await readHistory(local.executor, PROJECTION_IDENTITY, "courier")).entries, []);
});

void test("P33b card uses the unique actual weekly task due date and leaves ambiguous tasks unavailable", () => {
  const task: AssignedTask = {
    id: "task",
    point_id: "point",
    point_code: "OV-1",
    courier: "courier",
    action: "check",
    date: "2026-11-02",
    risk: "normal",
    version: "1",
    quadrant_id: "q",
    history: [],
  };
  const original = entry({ mapPoint: { ...MAP_POINT, dueDate: null } }),
    context = { timeZone: "America/Merida", epiWeek: "iso" };
  assert.equal(withMapDueDates([original], [task], context)[0]?.mapPoint?.dueDate, "2026-11-02");
  assert.equal(
    withMapDueDates([original], [task, { ...task, id: "ambiguous" }], context)[0]?.mapPoint
      ?.dueDate,
    null,
  );
});
