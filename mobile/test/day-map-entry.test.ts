import assert from "node:assert/strict";
import { test } from "node:test";
import { messages } from "@wolbachia/i18n";
import { componentHarness } from "./support/m-09-render.ts";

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
    },
  });
  const model = {
    tasks: [{ task }],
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
    isEmptyDay: true,
  }).find((candidate) => candidate.type === "DayMap");
  assert.ok(node);
  assert.equal(node.props.emptyMessage, messages["es-MX"]["mobile.map.emptyDay"]);
  assert.equal(node.props.fitToPoints, true);
  (node.props.onSelectPoint as (id: string) => void)(task.id);
  (node.props.onStart as (id: string) => void)(task.id);
  (node.props.onStart as (id: string) => void)("removed-task");
  (node.props.onDeselect as () => void)();
  assert.deepEqual(selected, [task]);
  assert.deepEqual(started, [task]);
  assert.equal(clears, 1);
});
