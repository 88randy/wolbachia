import assert from "node:assert/strict";
import { test } from "node:test";
import { darkTheme, lightTheme } from "@wolbachia/tokens";
import { createTranslate } from "../src/i18n/translate.ts";
import { planDay } from "../src/features/day/day-plan.ts";
import { buildDay } from "../src/features/day/domain.ts";
import type { AssignedTask } from "../src/features/day/types.ts";
import { closePendingPoints } from "../src/features/shift-close/pending-points.ts";
import { correctionDraft } from "../src/features/ovitrap-check/correction.ts";
import { doneBodyKey, isReviewedByOffice } from "../src/features/ovitrap-check/done-body-key.ts";
import type { HistoryEntry } from "../src/features/history/domain.ts";
import { componentHarness, flattenStyle } from "./support/m-09-render.ts";
import { makeDraft } from "./support/m-08-fixtures.ts";

const TASK: AssignedTask = {
  id: "t",
  point_id: "p",
  point_code: "OV-1",
  courier: "c",
  action: "check",
  date: "2026-12-01",
  risk: "normal",
  version: "1",
  quadrant_id: "q",
  lat: 20.9,
  lng: -89.6,
  history: [],
};
const now = new Date("2026-12-01T18:00:00Z");

function day(rows: readonly { date: string; complete?: boolean }[]) {
  const built = buildDay({
    tasks: rows.map(({ date, complete = false }, index) => ({
      task: { ...TASK, id: String(index), date },
      isKept: false,
      serverCompletion: complete,
    })),
    work: [],
    location: { kind: "unavailable" },
    now,
    epiWeek: "iso",
  });
  return { built, plan: planDay(built.tasks, { now, timeZone: "America/Merida", epiWeek: "iso" }) };
}

void test("next task falls back to the oldest startable overdue task once today's is done", () => {
  const { built, plan } = day([
    { date: "2026-12-01", complete: true },
    { date: "2026-11-30" },
    { date: "2026-11-23" },
  ]);
  // Monday is overdue but startable; last week's task is missed and never offered.
  assert.equal(plan.nextTask?.task.date, "2026-11-30");
  assert.equal(plan.offeredTasks.length, 1);
  // The return shape and the completion totals are unchanged.
  assert.deepEqual(Object.keys(plan).sort(), ["nextTask", "offeredTasks", "tasks"]);
  assert.equal(built.completed, 1);
});

void test("today's task still wins over an older overdue one, and nothing offered means no hero", () => {
  assert.equal(
    day([{ date: "2026-11-30" }, { date: "2026-12-01" }]).plan.nextTask?.task.date,
    "2026-12-01",
  );
  assert.equal(day([{ date: "2026-12-01", complete: true }]).plan.nextTask, undefined);
  assert.equal(day([{ date: "2026-12-03" }]).plan.nextTask, undefined);
});

void test("Button keeps its fill and border as a static style in both themes, outline stays unfilled", () => {
  for (const [scheme, theme] of [
    ["light", lightTheme],
    ["dark", darkTheme],
  ] as const) {
    const { render } = componentHarness({ locale: "es-MX", scheme, fontScale: 1.3 });
    const press = (variant: "primary" | "outline") => {
      const node = render("mobile/src/ui/Button.tsx", "Button", {
        label: "Empezar",
        variant,
        onPress: () => undefined,
      }).find(({ type }) => type === "Pressable");
      assert.ok(node);
      // NativeWind drops a `style` callback, which is what hid the fill on the map sheet.
      assert.notEqual(typeof node.props.style, "function");
      return flattenStyle(node.props.style);
    };
    const primary = press("primary");
    assert.equal(primary.backgroundColor, theme.color.action);
    assert.equal(primary.borderColor, theme.color.action);
    assert.equal(press("outline").backgroundColor, theme.color.surface);
  }
});

void test("map sheet Start renders the filled primary button", () => {
  const { render } = componentHarness({ locale: "es-MX", scheme: "light", fontScale: 1 });
  const point = { id: "x", lat: 1, lng: 1, label: "OV-1", isStartable: true };
  const nodes = render("mobile/src/maps/MapPointActions.tsx", "MapPointActions", {
    point,
    showDirections: false,
    onStart: () => undefined,
  });
  const start = nodes.find(({ props }) => props.accessibilityRole === "button");
  assert.ok(start);
  assert.equal(flattenStyle(start.props.style).backgroundColor, lightTheme.color.action);
});

void test("P10 header uses the list's total and says what the map leaves out", () => {
  const { built } = day([{ date: "2026-12-01" }, { date: "2026-12-03" }]);
  const t = createTranslate("es-MX");
  const model = {
    ...built,
    today: "2026-12-01",
    epiWeek: "iso",
    state: {},
    nextTask: undefined,
  };
  const { render } = componentHarness({
    locale: "es-MX",
    scheme: "light",
    fontScale: 1,
    stubs: {
      react: { useMemo: (factory: () => unknown) => factory() },
      "use-m-06.ts": { useM06: () => model },
      "use-field-zones.ts": { useFieldZones: () => [] },
      "P10Map.tsx": { P10Map: "DayMap" },
      "RouteProblems.tsx": { RouteProblems: "Problems" },
      "TrackNoticeBanner.tsx": { TrackNoticeBanner: "TrackNotice" },
      "ScreenScaffold.tsx": { ScreenScaffold: "Screen" },
      "MapRouteHeader.tsx": { MapRouteHeader: "Header" },
      "InfoNotice.tsx": { InfoNotice: "Notice" },
      "AppHeader.tsx": { AppHeader: "AppHeader" },
    },
  });
  const nodes = render("mobile/src/features/day/P10Screen.tsx", "P10Screen", {});
  const header = nodes.find(({ type }) => type === "Header");
  assert.ok(header);
  assert.equal(header.props.total, built.total);
  assert.equal(header.props.total, 2);
  const notes = nodes.filter(({ type }) => type === "Notice").map(({ props }) => props.message);
  assert.ok(notes.includes(t("field.map.otherWeek", { count: 1 })));
});

void test("a correction keeps the bag scanned in the current draft and drops the old visit's gate state", () => {
  const source = makeDraft({ eventId: "old", bagCode: "B-OLD" });
  const current = makeDraft({ eventId: "new", bagCode: "B-NEW", bagUuid: "bag-uuid" });
  const draft = correctionDraft(current, source, "void-id");
  assert.equal(draft.bagCode, "B-NEW");
  assert.equal(draft.bagUuid, "bag-uuid");
  assert.equal(draft.step, "finding");
  assert.equal(draft.replacesEventId, "old");
  assert.equal(draft.reviewAcknowledged, false);
});

void test("the wizard shows the repeat notice on its first page and resets the scroll per page", () => {
  const draft = makeDraft({ replacesEventId: null });
  const wizard = (flow: { page: string; isFirst: boolean; isLast: boolean }) => {
    const { render } = componentHarness({
      locale: "es-MX",
      scheme: "light",
      fontScale: 1,
      stubs: {
        "use-capture-flow.ts": {
          useCaptureFlow: () => ({ ...flow, number: 1, total: 7, isDone: true }),
        },
        "use-catalog-recovery.ts": { useCatalogRecovery: () => false },
        "ScreenScaffold.tsx": { ScreenScaffold: "Screen" },
        "RepeatBlock.tsx": { RepeatBlock: "Repeat" },
        "CaptureFooter.tsx": { CaptureFooter: "Footer" },
        "CapturePageBody.tsx": { CapturePageBody: "Body" },
        "CaptureNotices.tsx": { CaptureNotices: "Notices" },
        "DiscardCaptureBanner.tsx": { DiscardCaptureBanner: "Discard" },
        "DiagnosticLine.tsx": { DiagnosticLine: "Diagnostic" },
        "AppHeader.tsx": { AppHeader: "AppHeader" },
        "camera-fix.ts": { cameraFixAction: () => undefined },
      },
    });
    return render("mobile/src/features/ovitrap-check/CaptureWizard.tsx", "CaptureWizard", {
      draft,
      model: { state: { repeat: {} }, errorKey: null, isBusy: false },
    });
  };
  const first = wizard({ page: "finding", isFirst: true, isLast: false });
  assert.ok(first.some(({ type }) => type === "Repeat"));
  assert.equal(first.find(({ type }) => type === "Screen")?.props.scrollResetKey, "finding");
  const last = wizard({ page: "confirm", isFirst: false, isLast: true });
  assert.equal(
    last.some(({ type }) => type === "Repeat"),
    false,
  );
  assert.equal(last.find(({ type }) => type === "Screen")?.props.scrollResetKey, "confirm");
});

void test("the done screen stops promising a review once the office accepted the capture", () => {
  const entry = (status: HistoryEntry["status"]): HistoryEntry => ({
    id: "event",
    kind: "ovitrap.check",
    sourceId: "event",
    shiftId: null,
    time: null,
    codes: [],
    status,
    reason: null,
    author: null,
    voidsId: null,
    isServerDecision: false,
    observation: null,
  });
  assert.equal(isReviewedByOffice([entry("in_review")], "event"), false);
  assert.equal(isReviewedByOffice([entry("reviewed")], "other"), false);
  assert.equal(isReviewedByOffice([entry("reviewed")], "event"), true);
  assert.equal(doneBodyKey("in_review", false), "field.capture.doneReview");
  assert.equal(doneBodyKey("in_review", true), "field.capture.doneReviewed");
  assert.equal(doneBodyKey("sent", true), "field.capture.doneReviewed");
  assert.equal(doneBodyKey("rejected", true), "field.capture.doneRejected");
  assert.equal(doneBodyKey("pending", false), "field.capture.doneSaved");
});

void test("close lists only today's or overdue startable tasks without a capture", () => {
  const work = (taskId: string) => ({
    eventId: `e-${taskId}`,
    origin: "capture" as const,
    pointId: "p",
    captureDate: "2026-12-01",
    action: "check" as const,
    taskId,
    ovitrapId: null,
    status: "in_review" as const,
  });
  const rows = ["2026-12-01", "2026-12-03", "2026-12-01"].map((date, index) => ({
    task: { ...TASK, id: String(index), point_id: `p${String(index)}`, date },
    isKept: false,
    serverCompletion: false,
  }));
  const pending = closePendingPoints(
    { tasks: rows, work: [{ ...work("2"), pointId: "p2" }] },
    { now, timeZone: "America/Merida", epiWeek: "iso" },
  );
  // Task 1 is scheduled for Thursday, task 2 is already captured and in review.
  assert.deepEqual(
    pending.map(({ taskId }) => taskId),
    ["0"],
  );
});
