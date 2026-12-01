import assert from "node:assert/strict";
import { test } from "node:test";
import { locateDay } from "../src/features/day/locate-day.ts";
import type { LocationState } from "../src/features/day/location.ts";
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
      legend: () => void;
      selectNext: () => void;
    };
    mini.flush();
    return model;
  };
}

void test("the legend stays open while a stale selection is still being cleared and callbacks change identity", () => {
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
  const restored = render(options("A"));
  assert.equal(restored.sheet.selectedId, "A", "a restored point shows from the first render");
  restored.legend();
  assert.equal(deselects, 1);
  const open = render(options("A"));
  assert.deepEqual({ ...open.sheet }, { snap: "half", selectedId: null });
  assert.equal(open.point, null);
  // The persisted selection finally clears: the legend must still be open.
  assert.deepEqual({ ...render(options(null)).sheet }, { snap: "half", selectedId: null });
  assert.deepEqual({ ...render(options(null)).sheet }, { snap: "half", selectedId: null });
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

void test("locate centers on any known fix, old or outside the quadrant, and gives a reason otherwise", async () => {
  const fix = { lat: 21, lng: -89.6, accuracy_m: 10, fixedAt: 0 };
  const run = async (location: LocationState, permission = true) => {
    const centers: unknown[] = [];
    const notices: string[] = [];
    let retries = 0;
    await locateDay({
      requestPermission: () => Promise.resolve(permission),
      location,
      retryLocation: () => {
        retries += 1;
      },
      onCenter: (center) => centers.push(center),
      onNotice: (kind) => notices.push(kind),
    });
    return { centers, notices, retries };
  };
  const fresh = await run({ kind: "granted", fix });
  assert.deepEqual(fresh.centers, [[-89.6, 21]]);
  const old = await run({ kind: "stale", fix });
  assert.deepEqual(old.centers, [[-89.6, 21]], "an idle phone's old fix still centers the map");
  assert.deepEqual(old.notices, ["granted"], "the passive stale notice explains its age");
  const searching = await run({ kind: "searching" });
  assert.deepEqual(searching.centers, []);
  assert.deepEqual(searching.notices, ["searching"]);
  assert.equal(searching.retries, 1);
  assert.deepEqual((await run({ kind: "noFix" })).notices, ["noFix"]);
  const denied = await run({ kind: "denied" }, false);
  assert.deepEqual(denied.notices, ["denied"]);
  assert.equal(denied.retries, 0);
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
