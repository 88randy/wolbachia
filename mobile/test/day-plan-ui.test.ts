import assert from "node:assert/strict";
import { test } from "node:test";
import { planDay } from "../src/features/day/day-plan.ts";
import { buildDay } from "../src/features/day/domain.ts";
import { toMapPoints } from "../src/features/day/map-points.ts";
import type { AssignedTask } from "../src/features/day/types.ts";
import { createTranslate } from "../src/i18n/translate.ts";
import { ICON_PATHS } from "../src/ui/icon-paths.ts";
import { darkTheme, lightTheme } from "@wolbachia/tokens";
import { componentHarness, flattenStyle } from "./support/m-09-render.ts";
import type { RenderNode } from "./support/m-09-render.ts";

function renderedText(value: unknown): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map(renderedText).join("");
  if (!value || typeof value !== "object" || !("props" in value)) return "";
  const element = value as RenderNode;
  return typeof element.type === "function"
    ? renderedText(element.type(element.props))
    : renderedText(element.props.children);
}
function hasButton(nodes: readonly RenderNode[], label: string): boolean {
  return nodes.some(
    ({ type, props }) =>
      type === "Pressable" &&
      (props.accessibilityLabel === label || renderedText(props.children) === label),
  );
}

const TASK: AssignedTask = {
  id: "task",
  point_id: "point",
  point_code: "OV-1",
  courier: "courier",
  action: "check",
  date: "2026-11-30",
  risk: "normal",
  version: "1",
  quadrant_id: "quadrant",
  lat: 20.9,
  lng: -89.6,
  history: [],
};
const now = new Date("2026-11-30T11:00:00Z");
const noop = () => undefined;
const base = buildDay({
  tasks: [TASK, { ...TASK, id: "future", date: "2026-12-02" }].map((task) => ({
    task,
    isKept: false,
    serverCompletion: false,
  })),
  work: [],
  location: { kind: "unavailable" },
  now,
  epiWeek: "iso",
});
const plan = planDay(base.tasks, { now, timeZone: "America/Merida", epiWeek: "iso" });

void test("Mi ruta's next card opens today's task and keeps its counter without duplicating the task", () => {
  const started: string[] = [];
  const { render } = componentHarness({
    locale: "es-MX",
    scheme: "light",
    fontScale: 1.3,
    stubs: {
      "use-m-06.ts": {
        useM06: () => ({ ...base, ...plan, phase: "content", state: { navigation: null } }),
      },
      "use-start-task.ts": { useStartTask: () => (task: AssignedTask) => started.push(task.id) },
      "RouteProblems.tsx": { RouteProblems: () => null },
      "UnfinishedNotice.tsx": { UnfinishedNotice: () => null },
      "AppHeader.tsx": { AppHeader: () => null },
      "ScreenScaffold.tsx": { ScreenScaffold: ({ children }: { children: unknown }) => children },
    },
  });
  const nodes = render("mobile/src/features/day/P9Screen.tsx", "P9Screen", {});
  const starts = nodes.filter(({ props }) => props.accessibilityLabel === "Empezar");
  assert.equal(starts.length, 1);
  const button = starts[0];
  assert.ok(button);
  (button.props.onPress as () => void)();
  assert.deepEqual(started, ["task"]);
  assert.ok(nodes.some(({ props }) => props.children === "Revisar ovitrampa · Atrasada 5 h"));
});

void test("route and P10 cards render localized lateness, while future cards retain directions without Start", () => {
  for (const locale of ["es-MX", "en"] as const) {
    for (const scheme of ["light", "dark"] as const) {
      const { render, invoke } = componentHarness({
        locale,
        scheme,
        fontScale: 1.3,
        stubs: {
          react: { useMemo: (factory: () => unknown) => factory() },
          "use-organization-time-zone.ts": { useOrganizationTimeZone: () => "America/Merida" },
        },
      });
      const t = createTranslate(locale);
      const overdue = t("field.day.overdueHours", { count: 5 });
      const row = plan.tasks[0];
      assert.ok(row);
      const route = render("mobile/src/features/day/RouteCard.tsx", "RouteCard", {
        row,
        isActing: false,
        navigationFailed: false,
        onDirections: noop,
        onStart: noop,
      });
      assert.ok(route.some(({ props }) => props.children === overdue));
      const point = toMapPoints([row], t, locale)[0];
      assert.ok(point);
      const map = render("mobile/src/maps/MapFooter.tsx", "MapFooter", {
        point,
        children: invoke("mobile/src/maps/MapPointActions.tsx", "MapPointActions", {
          point,
          showDirections: true,
          onStart: noop,
        }),
      });
      assert.ok(map.some(({ props }) => props.children === overdue));
      const futureRow = plan.tasks[1];
      assert.ok(futureRow);
      const futurePoint = toMapPoints([futureRow], t, locale)[0];
      assert.ok(futurePoint);
      const futureMap = render("mobile/src/maps/MapFooter.tsx", "MapFooter", {
        point: futurePoint,
        children: invoke("mobile/src/maps/MapPointActions.tsx", "MapPointActions", {
          point: futurePoint,
          showDirections: true,
          onStart: noop,
        }),
      });
      const scheduledLabel = t("field.day.scheduledFor", {
        day: locale === "en" ? "Wednesday" : "miércoles",
      });
      assert.ok(futureMap.some(({ props }) => props.children === scheduledLabel));
      assert.equal(hasButton(futureMap, t("field.day.start")), false);
      assert.equal(hasButton(futureMap, t("mobile.map.go")), true);
      const future = render("mobile/src/features/day/RouteCard.tsx", "RouteCard", {
        row: plan.tasks[1],
        isActing: false,
        navigationFailed: false,
        onDirections: noop,
        onStart: noop,
      });
      assert.ok(future.some(({ props }) => props.children === scheduledLabel));
      assert.ok(!future.some(({ props }) => props.accessibilityLabel === t("field.day.start")));
      assert.ok(!future.some(({ props }) => props.children === t("mobile.day.pendingStatus")));
      assert.ok(
        !future.some(({ props }) => props.children === t("mobile.calendar.statusScheduled")),
      );
      assert.ok(future.some(({ props }) => props.accessibilityLabel === t("mobile.day.navigate")));
      assert.ok(future.some(({ props }) => props.d === ICON_PATHS.calendar));
      const theme = scheme === "dark" ? darkTheme : lightTheme;
      const scheduled = future.filter(
        ({ props }) =>
          typeof props.children === "string" &&
          props.children.startsWith(locale === "en" ? "Scheduled for" : "Programado para"),
      );
      assert.equal(scheduled.length, 1);
      assert.equal(flattenStyle(scheduled[0]?.props.style).color, theme.color.status.info.fg);
    }
  }
});

void test("unknown and missed route rows keep Directions without Start, and missed shows its alert", () => {
  const { render } = componentHarness({ locale: "es-MX", scheme: "light", fontScale: 1.3 });
  const row = plan.tasks[0];
  assert.ok(row);
  for (const task of [
    { ...row, completion: "unknown", timing: { ...row.timing, canStart: false } },
    { ...row, timing: { kind: "missed", canStart: false, hours: null } },
  ]) {
    const route = render("mobile/src/features/day/RouteCard.tsx", "RouteCard", {
      row: task,
      isActing: false,
      navigationFailed: false,
      onDirections: noop,
      onStart: noop,
    });
    assert.ok(route.some(({ props }) => props.accessibilityLabel === "Cómo llegar"));
    assert.ok(!route.some(({ props }) => props.accessibilityLabel === "Empezar"));
    if (task.timing.kind === "missed") {
      assert.ok(route.some(({ props }) => props.d === ICON_PATHS.alert));
      assert.equal(route.filter(({ props }) => props.children === "Sin hacer").length, 1);
    }
  }
});
