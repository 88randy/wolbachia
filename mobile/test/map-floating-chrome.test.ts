import assert from "node:assert/strict";
import { test } from "node:test";
import { lightTheme } from "@wolbachia/tokens";
import { createTranslate } from "../src/i18n/translate.ts";
import {
  INITIAL_MAP_SHEET,
  mapSheetHeights,
  transitionMapSheet,
} from "../src/maps/map-sheet-state.ts";
import type { MapStatusFilter } from "../src/maps/map-status-filter.ts";
import type { MapPoint } from "../src/maps/map-types.ts";
import { MAP_STATUSES } from "../src/maps/task-map-presentation.ts";
import { componentHarness, flattenStyle, minHeightOf } from "./support/m-09-render.ts";
import { miniReact } from "./support/mini-react.ts";
import type { RenderNode } from "./support/m-09-render.ts";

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
const POINTS = [
  point("P-1"),
  point("P-2", { isNext: true }),
  point("P-3", { status: "sent", statusLabel: "Enviado" }),
];
/** Visual min height plus the hit slop on both sides: what the finger can hit. */
const touchHeight = (node: RenderNode) => {
  const slop = node.props.hitSlop as { top: number; bottom: number } | undefined;
  return minHeightOf(node) + (slop ? slop.top + slop.bottom : 0);
};
const buttons = (nodes: readonly RenderNode[]) =>
  nodes.filter(({ props }) => props.accessibilityRole === "button");
const press = (node: RenderNode | undefined) => {
  assert.ok(node);
  (node.props.onPress as () => void)();
};

/** Redraws a stateful component, running its effects like React after a commit. */
function stateful() {
  const mini = miniReact();
  return {
    reset: () => {
      mini.begin();
    },
    flush: () => {
      mini.flush();
    },
    react: mini.react,
  };
}

void test("filter sheet lists every status with its day-wide count, applies a choice and closes", () => {
  for (const locale of ["es-MX", "en"] as const) {
    const t = createTranslate(locale);
    const calls: (MapStatusFilter | "close")[] = [];
    const harness = componentHarness({ locale, scheme: "dark", fontScale: 1.3 });
    const props = {
      isOpen: true,
      points: POINTS,
      filter: "pending",
      onFilter: (status: MapStatusFilter) => calls.push(status),
      onClose: () => calls.push("close"),
    };
    const nodes = harness.render("mobile/src/maps/MapFilterSheet.tsx", "MapFilterSheet", props);
    const chips = buttons(nodes);
    const all = chips.find(
      (c) => c.props.accessibilityLabel === `${t("mobile.map.allStatuses")}, 3`,
    );
    const sent = chips.find((c) => c.props.accessibilityLabel === `${t(MAP_STATUSES.sent.key)}, 1`);
    const pending = chips.find(
      (c) => c.props.accessibilityLabel === `${t(MAP_STATUSES.pending.key)}, 2`,
    );
    assert.ok(all && sent && pending, "counts come from all points, not the filtered ones");
    assert.equal((pending.props.accessibilityState as { selected: boolean }).selected, true);
    assert.ok(nodes.some(({ props }) => props.accessibilityViewIsModal === true));
    press(sent);
    assert.deepEqual(calls, ["sent", "close"]);
    const closed = harness.render("mobile/src/maps/MapFilterSheet.tsx", "MapFilterSheet", {
      ...props,
      isOpen: false,
    });
    assert.equal(closed.length, 0, "a closed sheet renders nothing");
  }
});

void test("filter button names the active filter and its count", () => {
  const t = createTranslate("es-MX");
  const harness = componentHarness({ locale: "es-MX", scheme: "light", fontScale: 1.3 });
  let opened = 0;
  const [button] = buttons(
    harness.render("mobile/src/maps/MapFilterButton.tsx", "MapFilterButton", {
      filter: "pending",
      count: 2,
      onPress: () => (opened += 1),
    }),
  );
  assert.ok(button);
  assert.equal(
    button.props.accessibilityLabel,
    t("mobile.map.filterButton", { status: t(MAP_STATUSES.pending.key), count: "2" }),
  );
  assert.ok(touchHeight(button) >= 44, "32 dp pill plus hit slop reaches 44 dp");
  press(button);
  assert.equal(opened, 1);
});

void test("peek is one row: next task with its status and Start; a picked point drops the 'next' prefix", () => {
  const t = createTranslate("es-MX");
  const harness = componentHarness({ locale: "es-MX", scheme: "light", fontScale: 1.3 });
  const started: string[] = [];
  const opened: string[] = [];
  const draw = (extra: Record<string, unknown>) =>
    harness.render("mobile/src/maps/MapPeekContent.tsx", "MapPeekContent", {
      points: POINTS,
      point: null,
      onSelect: (id: string) => opened.push(id),
      onStart: (id: string) => started.push(id),
      ...extra,
    });
  const next = buttons(draw({}));
  const [row, start] = next;
  assert.ok(row && start);
  assert.equal(
    row.props.accessibilityLabel,
    `${t("mobile.map.peekNext", { point: "P-2" })}, Pendiente`,
  );
  assert.equal(next.length, 2);
  assert.ok(minHeightOf(row) >= 48 && minHeightOf(start) >= 48);
  press(start);
  press(row);
  assert.deepEqual(started, ["P-2"]);
  assert.deepEqual(opened, ["P-2"]);
  const picked = buttons(draw({ point: POINTS[0] }));
  assert.equal(picked[0]?.props.accessibilityLabel, "P-1, Pendiente");
  const done = buttons(draw({ points: [point("P-9", { isStartable: false })] }));
  assert.equal(done.length, 1, "a finished point offers no Start");
  const noNext = buttons(draw({ points: [point("P-4")] }));
  assert.equal(
    noNext[0]?.props.accessibilityLabel,
    `${t("mobile.map.peekNext", { point: "P-4" })}, Pendiente`,
  );
});

void test("peek shows the empty-day message and the loading skeleton instead of a row", () => {
  const harness = componentHarness({ locale: "es-MX", scheme: "light", fontScale: 1 });
  const base = { points: [], point: null, onSelect: () => undefined };
  const empty = harness.render("mobile/src/maps/MapPeekContent.tsx", "MapPeekContent", {
    ...base,
    emptyMessage: "Hoy no tienes puntos",
  });
  assert.ok(empty.some(({ props }) => props.children === "Hoy no tienes puntos"));
  assert.equal(buttons(empty).length, 0);
  const loading = harness.render("mobile/src/maps/MapPeekContent.tsx", "MapPeekContent", {
    ...base,
    isLoading: true,
  });
  assert.ok(
    loading.some(({ props }) => (props.accessibilityState as { busy?: boolean } | undefined)?.busy),
  );
});

void test("notice pill counts, expands to the full text and stays dismissed until the notices change", () => {
  const t = createTranslate("es-MX");
  const store = stateful();
  const harness = componentHarness({
    locale: "es-MX",
    scheme: "light",
    fontScale: 1.3,
    stubs: { react: store.react },
  });
  const draw = (props: { count: number; signature: string; reveal?: number }) => {
    store.reset();
    const nodes = harness.render("mobile/src/maps/MapNoticePill.tsx", "MapNoticePill", {
      reveal: 0,
      ...props,
      tone: "warning",
      children: { type: "FullText", props: {} },
    });
    store.flush();
    return nodes;
  };
  const label = (nodes: readonly RenderNode[]) =>
    buttons(nodes).map((n) => n.props.accessibilityLabel);
  assert.deepEqual(draw({ count: 0, signature: "" }), []);
  const collapsed = draw({ count: 2, signature: "a|b" });
  assert.ok(!collapsed.some(({ type }) => type === "FullText"), "text is hidden until tapped");
  assert.ok(
    label(collapsed)[0]
      ?.toString()
      .startsWith(t("mobile.map.notices", { count: 2 })),
  );
  press(buttons(collapsed)[0]);
  const expanded = draw({ count: 2, signature: "a|b" });
  assert.ok(expanded.some(({ type }) => type === "FullText"));
  assert.ok(expanded.some(({ props }) => props.children === t("mobile.map.noticesCollapse")));
  press(buttons(expanded)[0]);
  press(
    buttons(draw({ count: 2, signature: "a|b" })).find(
      (n) => n.props.accessibilityLabel === t("mobile.map.noticesDismiss"),
    ),
  );
  assert.deepEqual(draw({ count: 2, signature: "a|b" }), []);
  assert.ok(draw({ count: 3, signature: "a|b|c" }).length > 0, "a new notice brings the pill back");
  // A locate tap that failed opens the pill (even a dismissed one) so the reason is on screen.
  press(
    buttons(draw({ count: 3, signature: "a|b|c" })).find(
      (n) => n.props.accessibilityLabel === t("mobile.map.noticesDismiss"),
    ),
  );
  assert.deepEqual(draw({ count: 3, signature: "a|b|c" }), []);
  draw({ count: 3, signature: "a|b|c", reveal: 1 });
  assert.ok(
    draw({ count: 3, signature: "a|b|c", reveal: 1 }).some(({ type }) => type === "FullText"),
  );
});

void test("floating top controls carry progress, filter and list toggle and wrap instead of overlapping", () => {
  const t = createTranslate("es-MX");
  const store = stateful();
  const harness = componentHarness({
    locale: "es-MX",
    scheme: "dark",
    fontScale: 1.3,
    stubs: { react: store.react, "SyncChip.tsx": { SyncChip: "SyncChip" } },
  });
  let listOpens = 0;
  const nodes = harness.render("mobile/src/maps/MapFloatingTop.tsx", "MapFloatingTop", {
    chrome: {
      completed: 1,
      total: 34,
      notices: { count: 0, tone: "info", signature: "", children: null },
    },
    allPoints: POINTS,
    model: { points: POINTS, filter: "all", onFilter: () => undefined },
    onViewList: () => (listOpens += 1),
  });
  const progress = nodes.find(({ props }) => props.accessibilityRole === "progressbar");
  assert.ok(progress);
  assert.equal(
    progress.props.accessibilityLabel,
    t("field.day.progress", { completed: 1, total: 34 }),
  );
  assert.deepEqual(
    { ...(progress.props.accessibilityValue as object) },
    { min: 0, max: 34, now: 1 },
  );
  assert.ok(nodes.some(({ props }) => props.children === "1/34"));
  assert.ok(
    nodes.some(({ type }) => type === "SyncChip"),
    "the sync chip floats with the controls",
  );
  const row = nodes.find(
    ({ props }) =>
      (props.style as { flexWrap?: string } | undefined)?.flexWrap === "wrap" &&
      props.pointerEvents === "box-none",
  );
  assert.ok(row, "the control row wraps at large text");
  const list = buttons(nodes).find((n) => n.props.accessibilityLabel === t("mobile.map.viewList"));
  press(list);
  assert.equal(listOpens, 1);
  assert.ok(
    buttons(nodes).some((n) => String(n.props.accessibilityLabel).startsWith("Filtrar por estado")),
  );
});

void test("full-screen sheet: selecting opens half, closing returns to peek, and the map keeps over 70% of an S24", () => {
  const picked = transitionMapSheet(INITIAL_MAP_SHEET, { type: "select", id: "a", snap: "half" });
  assert.deepEqual(picked, { snap: "half", selectedId: "a" });
  assert.deepEqual(transitionMapSheet(picked, { type: "close" }), INITIAL_MAP_SHEET);
  // 1080x2340 at 2.625 px/dp is about 891 dp; the canvas stops at the 64 dp tab bar.
  const screen = 891;
  const canvas = screen - 64;
  for (const scale of [1, 1.3]) {
    const heights = mapSheetHeights(canvas, scale, { topReserve: 24 + 56 });
    assert.ok((canvas - heights.peek) / screen >= 0.7, `peek at font scale ${String(scale)}`);
    assert.ok(heights.peek < heights.half && heights.half < heights.full);
    assert.ok(canvas - heights.full >= 80, "full detent leaves the floating top row uncovered");
  }
  const classic = mapSheetHeights(canvas, 1);
  assert.ok(classic.peek > mapSheetHeights(canvas, 1, { topReserve: 0 }).peek);
});

void test("the notice pill is info-styled for info notices and amber only for warnings", () => {
  const harness = componentHarness({ locale: "es-MX", scheme: "light", fontScale: 1 });
  const fill = (tone: "info" | "warning") =>
    harness
      .render("mobile/src/maps/MapNoticeSummary.tsx", "MapNoticeSummary", {
        count: 1,
        tone,
        onExpand: () => undefined,
        onDismiss: () => undefined,
      })
      .map(({ props }) => flattenStyle(props.style).backgroundColor);
  assert.ok(fill("info").includes(lightTheme.color.status.info.bg));
  assert.ok(!fill("info").includes(lightTheme.color.status.warning.bg));
  assert.ok(fill("warning").includes(lightTheme.color.status.warning.bg));
});

void test("opening the map clears a restored selection once, after the day has loaded", () => {
  let cleared = 0;
  const ref = { current: false };
  const harness = componentHarness({
    locale: "es-MX",
    scheme: "light",
    fontScale: 1,
    stubs: {
      react: {
        useRef: () => ref,
        useEffect: (run: () => void) => {
          run();
        },
      },
    },
  });
  const model = {
    clearSelection: () => {
      cleared += 1;
    },
    state: null,
    selected: { task: {} },
  };
  const run = (extra: Record<string, unknown>) =>
    harness.invoke(
      "mobile/src/features/day/use-clear-stale-selection.ts",
      "useClearStaleSelection",
      {
        ...model,
        ...extra,
      },
    );
  // The hook takes the whole model; the harness passes its props object as that argument.
  run({ state: null });
  assert.equal(cleared, 0, "nothing is cleared before the day loads");
  run({ state: {} });
  assert.equal(cleared, 1);
  run({ state: {} });
  assert.equal(cleared, 1, "only the first load clears; a later tap selects normally");
});
