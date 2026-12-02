import assert from "node:assert/strict";
import { test } from "node:test";
import { centerBelowTopControls } from "../src/maps/map-geo.ts";
import type { MapPoint } from "../src/maps/map-types.ts";
import { componentHarness } from "./support/m-09-render.ts";
import { miniReact } from "./support/mini-react.ts";

const point = (id: string, extra: Partial<MapPoint> = {}): MapPoint => ({
  id,
  lat: 21,
  lng: -89.6,
  label: id,
  statusLabel: "Pendiente",
  tone: "info",
  icon: "clock",
  status: "pending",
  ...extra,
});
const POINTS = [point("A"), point("B", { isNext: true }), point("C")];

/** Renders the real useTaskMap hook; each call returns its model after the effects have run. */
function taskMapHarness() {
  const mini = miniReact();
  const harness = componentHarness({
    locale: "es-MX",
    scheme: "light",
    fontScale: 1,
    stubs: { react: mini.react },
  });
  return (options: Record<string, unknown>) => {
    mini.begin();
    const model = harness.invoke("mobile/src/maps/use-task-map.ts", "useTaskMap", options) as {
      point: MapPoint | null;
      sheet: { snap: string; selectedId: string | null };
      focus: { id: string; nonce: number } | null;
      isLegendOpen: boolean;
      legend: () => void;
      close: () => void;
      select: (id: string) => void;
      selectNext: () => void;
    };
    mini.flush();
    return model;
  };
}

void test("the legend is its own card: opening it never changes the sheet snap or the selection", () => {
  const render = taskMapHarness();
  let deselects = 0;
  const options = (selectedId: string | null) => ({
    points: POINTS,
    selectedId,
    onSelectPoint: () => undefined,
    // A new function every render, as P10 creates it.
    onDeselect: () => {
      deselects += 1;
    },
    selectSnap: "half",
  });
  const start = render(options(null));
  assert.deepEqual({ ...start.sheet }, { snap: "peek", selectedId: null });
  start.legend();
  const open = render(options(null));
  assert.equal(open.isLegendOpen, true);
  assert.deepEqual(
    { ...open.sheet },
    { snap: "peek", selectedId: null },
    "the sheet stays at peek",
  );
  assert.equal(deselects, 0, "no selection is touched");
  // Renders, a late persisted selection and callback changes do not close it: only the user does.
  for (const selectedId of [null, null, "A", "A"]) {
    assert.equal(render(options(selectedId)).isLegendOpen, true);
  }
  render(options("A")).legend();
  assert.equal(render(options("A")).isLegendOpen, false, "its close button ends it");
});

void test("a map tap or picking a point also ends the legend card", () => {
  const render = taskMapHarness();
  const options = { points: POINTS, selectedId: null, onSelectPoint: () => undefined };
  render(options).legend();
  render(options).close();
  assert.equal(render(options).isLegendOpen, false);
  render(options).legend();
  render(options).select("A");
  assert.equal(render(options).isLegendOpen, false);
});

void test("a restored selection is cleared once and hidden from the map from the first loaded render", () => {
  const mini = miniReact();
  const harness = componentHarness({
    locale: "es-MX",
    scheme: "light",
    fontScale: 1,
    stubs: { react: mini.react },
  });
  let clears = 0;
  const model = (state: object | null, selectedId: string | null) => ({
    state,
    selected: selectedId === null ? null : { task: { id: selectedId } },
    clearSelection: () => {
      clears += 1;
    },
  });
  const render = (input: ReturnType<typeof model>) => {
    mini.begin();
    const shown = harness.invoke(
      "mobile/src/features/day/use-clear-stale-selection.ts",
      "useClearStaleSelection",
      input,
    );
    mini.flush();
    return shown;
  };
  assert.equal(render(model(null, null)), null, "nothing before the day loads");
  assert.equal(render(model({}, "P1")), null, "the restored point never reaches the sheet");
  assert.equal(clears, 1);
  assert.equal(render(model({}, "P1")), null);
  assert.equal(clears, 1, "cleared once");
  assert.equal(render(model({}, null)), null, "the clear landed");
  assert.equal(render(model({}, "P1")), "P1", "picking the same point later is a real selection");
});

void test("next point answers at once with the sheet and an animated camera request", () => {
  const render = taskMapHarness();
  const selected: string[] = [];
  const options = {
    points: POINTS,
    selectedId: null,
    onSelectPoint: (id: string) => selected.push(id),
    selectSnap: "half",
  };
  render(options).selectNext();
  const first = render(options);
  assert.deepEqual(selected, ["B"], "starts from the next task of the day");
  assert.equal(first.point?.id, "B", "no wait for the caller to persist the selection");
  assert.equal(first.sheet.snap, "half");
  assert.deepEqual({ ...first.focus }, { id: "B", nonce: 1 });
  first.selectNext();
  const second = render(options);
  assert.deepEqual({ ...second.focus }, { id: "C", nonce: 2 });
  second.selectNext();
  second.selectNext();
  assert.equal(render(options).focus?.nonce, 4);
});

void test("the list button opens Mi ruta on top of the map, so Back returns to the map", () => {
  const pushed: unknown[] = [];
  let pops = 0;
  const { render } = componentHarness({
    locale: "es-MX",
    scheme: "light",
    fontScale: 1,
    stubs: {
      react: { useMemo: (factory: () => unknown) => factory() },
      "MapView.tsx": { MapView: "DayMap" },
      "use-own-track.ts": { useOwnTrack: () => [] },
      "use-locate-day.ts": { useLocateDay: () => ({ notice: null, center: null, taps: 0 }) },
      "use-start-task.ts": { useStartTask: () => () => undefined },
      "use-clear-stale-selection.ts": { useClearStaleSelection: () => undefined },
      "use-p10-notices.tsx": { useP10Chrome: () => ({}) },
      "NavigationProvider.tsx": {
        useNavigation: () => ({
          push: (route: unknown) => pushed.push(route),
          popToRoot: () => {
            pops += 1;
          },
        }),
      },
    },
  });
  const map = render("mobile/src/features/day/P10Map.tsx", "P10Map", {
    model: {
      tasks: [],
      today: "2026-12-01",
      now: new Date("2026-12-01T18:00:00Z"),
      location: { kind: "unavailable" },
      state: { navigation: null, maxGpsAccuracyM: null },
      nextTask: null,
      selected: null,
    },
    points: [],
    zones: [],
    notes: [],
    isEmptyDay: false,
  }).find(({ type }) => type === "DayMap");
  assert.ok(map);
  (map.props.onViewList as () => void)();
  assert.deepEqual(JSON.parse(JSON.stringify(pushed)), [{ name: "day" }]);
  assert.equal(pops, 0, "it must not return to Mi día");
});

void test("next point centers the target below the top controls, not at the top edge", () => {
  const target: [number, number] = [-89.6, 21];
  assert.deepEqual(centerBelowTopControls(target, 16, 0), target);
  const shifted = centerBelowTopControls(target, 16, 80);
  // Half the reserved height, in degrees per dp at zoom 16, scaled by cos(latitude).
  const expected = 21 + 40 * (360 / (512 * 2 ** 16)) * Math.cos((21 * Math.PI) / 180);
  assert.equal(shifted[0], -89.6);
  assert.ok(Math.abs(shifted[1] - expected) < 1e-12);
  assert.ok(
    shifted[1] > target[1],
    "the camera center is north, so the target sits lower on screen",
  );
});

void test("next point centers between the top controls and the sheet it is settling to, not the old inset (#436)", () => {
  const { render } = componentHarness({
    locale: "es-MX",
    scheme: "light",
    fontScale: 1,
    stubs: {
      "@maplibre/maplibre-react-native": { Map: "Map" },
      "MapCamera.tsx": { MapCamera: "Camera" },
      "MapLayers.tsx": { MapLayers: "Layers" },
      "use-map-canvas.ts": { useMapCanvas: () => ({ map: {}, view: {}, zoom: 16 }) },
    },
  });
  const nodes = render("mobile/src/maps/MapCanvas.tsx", "MapCanvas", {
    points: POINTS,
    zones: [],
    lines: [],
    selectedId: "B",
    onSelectPoint: () => undefined,
    focus: { id: "B", nonce: 1 },
    mapStyle: {},
    // The sheet still reports its peek inset while it moves to half plus its control row.
    bottomPadding: 96,
    focusBottom: 400,
    topReserve: 120,
  });
  const camera = nodes.find(({ type }) => type === "Camera");
  assert.ok(camera);
  assert.deepEqual(JSON.parse(JSON.stringify(camera.props.focus)), {
    center: [-89.6, 21],
    nonce: 1,
    shiftDown: 120 + 96 - 400,
  });
});
