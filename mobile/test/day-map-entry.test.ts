import assert from "node:assert/strict";
import { test } from "node:test";
import { messages } from "@wolbachia/i18n";
import { componentHarness } from "./support/m-09-render.ts";

void test("P10 clock ticks preserve point and zone identity until the task day changes", () => {
  const memo: { deps: readonly unknown[]; value: unknown }[] = [];
  let cursor = 0;
  const model = { tasks: [], today: "2026-11-30", epiWeek: "iso", now: 0 };
  const zones: unknown[] = [];
  const translate = (key: string) => key;
  const { render } = componentHarness({
    locale: "en",
    scheme: "light",
    fontScale: 1,
    stubs: {
      react: {
        useMemo: (factory: () => unknown, deps: readonly unknown[]) => {
          const index = cursor++;
          if (!memo[index] || deps.some((value, offset) => value !== memo[index]?.deps[offset]))
            memo[index] = { deps, value: factory() };
          return memo[index].value;
        },
      },
      "use-m-06.ts": { useM06: () => model },
      "use-field-zones.ts": { useFieldZones: () => zones },
      "P10Map.tsx": { P10Map: "DayMap" },
      "ScreenScaffold.tsx": { ScreenScaffold: "Screen" },
      "I18nProvider.tsx": { useT: () => translate, useLocale: () => "en" },
    },
  });
  const draw = () => {
    cursor = 0;
    return render("mobile/src/features/day/P10Screen.tsx", "P10Screen", {}).find(
      (node) => node.type === "DayMap",
    )?.props;
  };
  const first = draw();
  model.now++;
  const tick = draw();
  assert.ok(first && tick);
  assert.equal(first.points, tick.points);
  assert.equal(first.zones, tick.zones);
  model.today = "2026-12-01";
  assert.notEqual(draw()?.points, first.points);
});

void test("P10 starts the exact selected task through Mi ruta's hook and keeps empty-day selection controls outside the map", () => {
  const task = { id: "today-remove", point_id: "point-385", action: "remove" };
  const started: unknown[] = [],
    selected: unknown[] = [];
  let clears = 0;
  const { render } = componentHarness({
    locale: "es-MX",
    scheme: "dark",
    fontScale: 1.3,
    stubs: {
      react: { useMemo: (factory: () => unknown) => factory() },
      "MapView.tsx": { MapView: "DayMap" },
      "use-own-track.ts": { useOwnTrack: () => [] },
      "use-locate-day.ts": { useLocateDay: () => ({ notice: null, center: null }) },
      "use-start-task.ts": { useStartTask: () => (value: unknown) => started.push(value) },
      "use-p10-notices.tsx": {
        useP10Chrome: () => ({
          completed: 0,
          total: 0,
          notices: { count: 0, tone: "info", signature: "", reveal: 0, children: null },
        }),
      },
      "use-clear-stale-selection.ts": { useClearStaleSelection: () => undefined },
    },
  });
  const model = {
    tasks: [{ task }],
    today: "2026-11-30",
    now: new Date("2026-11-30T18:00:00Z"),
    location: { kind: "unavailable" },
    state: { navigation: null, maxGpsAccuracyM: null },
    nextTask: null,
    selected: null,
    select: (value: unknown) => selected.push(value),
    clearSelection: () => {
      clears += 1;
    },
  };
  const node = render("mobile/src/features/day/P10Map.tsx", "P10Map", {
    model,
    points: [],
    zones: [],
    notes: [],
    isEmptyDay: true,
  }).find((candidate) => candidate.type === "DayMap");
  assert.ok(node);
  assert.equal(node.props.emptyMessage, messages["es-MX"]["mobile.map.emptyDay"]);
  assert.equal(node.props.fitToPoints, true);
  assert.equal(node.props.initialFilter, "pending", "P10 opens on pending work");
  assert.equal(node.props.isLoading, false);
  (node.props.onSelectPoint as (id: string) => void)(task.id);
  (node.props.onStart as (id: string) => void)(task.id);
  (node.props.onStart as (id: string) => void)("removed-task");
  (node.props.onDeselect as () => void)();
  assert.deepEqual(selected, [task]);
  assert.deepEqual(started, [task]);
  assert.equal(clears, 1);
  const loading = render("mobile/src/features/day/P10Map.tsx", "P10Map", {
    model: { ...model, state: null },
    points: [],
    zones: [],
    notes: [],
    isEmptyDay: false,
  }).find((candidate) => candidate.type === "DayMap");
  assert.equal(loading?.props.isLoading, true, "loading must reach the sheet skeleton");
  assert.equal(loading.props.emptyMessage, undefined, "loading is not empty-day copy");
});
