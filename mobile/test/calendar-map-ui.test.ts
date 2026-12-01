import assert from "node:assert/strict";
import { test } from "node:test";
import { messages } from "@wolbachia/i18n";
import type { CalendarMapModel } from "../src/features/calendar/use-calendar-map.ts";
import type { CalendarView } from "../src/features/calendar/service.ts";
import { componentHarness, flattenStyle } from "./support/m-09-render.ts";
import type { RenderNode } from "./support/m-09-render.ts";

const view = { isHistoryAvailable: true, identityKey: "owner-session" } as CalendarView;
const model = (patch: Partial<CalendarMapModel> = {}): CalendarMapModel => ({
  view,
  hasError: false,
  isKept: true,
  lines: [],
  points: [],
  title: "date",
  selectedId: null,
  select: () => undefined,
  deselect: () => undefined,
  retry: () => Promise.resolve(),
  refresh: () => Promise.resolve(),
  ...patch,
});
const matrix = (["es-MX", "en"] as const).flatMap((locale) =>
  (["light", "dark"] as const).map((scheme) => ({ locale, scheme, fontScale: 1.3 })),
);
function harness(options: (typeof matrix)[number]) {
  return componentHarness({
    ...options,
    stubs: {
      "MapView.tsx": { MapView: (props: RenderNode["props"]) => ({ type: "MapBoundary", props }) },
      "Skeleton.tsx": { Skeleton: () => ({ type: "Skeleton", props: {} }) },
    },
  });
}

void test("P33b shows retained-empty, not-kept, unavailable and loading states discreetly in both themes/locales at 130%", () => {
  matrix.forEach((options) => {
    const { render } = harness(options),
      m = messages[options.locale];
    const cases: readonly [CalendarMapModel, string | null, "sheet" | "notice" | "loading"][] = [
      [model(), m["mobile.map.noWorkedPoints"], "sheet"],
      [model({ isKept: false }), m["mobile.map.dayNotKept"], "notice"],
      [
        model({ view: { ...view, isHistoryAvailable: false } }),
        m["mobile.history.unavailable"],
        "notice",
      ],
      [model({ view: null }), null, "loading"],
    ];
    for (const [state, label, presentation] of cases) {
      const nodes = render(
        "mobile/src/features/calendar/CalendarMapContent.tsx",
        "CalendarMapContent",
        { model: state },
      );
      if (presentation === "sheet")
        assert.equal(nodes.find((node) => node.type === "MapBoundary")?.props.emptyMessage, label);
      else if (label)
        assert.ok(nodes.some((node) => node.type === "Text" && node.props.children === label));
      else assert.ok(nodes.some((node) => node.type === "Skeleton"));
      if (presentation === "notice")
        assert.equal(
          nodes.some((node) => node.type === "MapBoundary"),
          false,
        );
      for (const node of nodes.filter((candidate) => candidate.type === "Text")) {
        assert.equal(node.props.numberOfLines, undefined);
        assert.notEqual(node.props.allowFontScaling, false);
        assert.ok(Number(flattenStyle(node.props.style).fontSize) >= 12);
      }
    }
  });
});

void test("P33b shares point selection and close callbacks with the map card and never starts historical work", () => {
  let selected: string | null = null;
  const state = model({
    selectedId: "worked",
    select: (id) => {
      selected = id;
    },
    deselect: () => {
      selected = null;
    },
  });
  const nodes = harness({ locale: "es-MX", scheme: "light", fontScale: 1.3 }).render(
    "mobile/src/features/calendar/CalendarMapContent.tsx",
    "CalendarMapContent",
    { model: state },
  );
  const map = nodes.find((node) => node.type === "MapBoundary");
  assert.ok(map);
  assert.equal(map.props.selectedId, "worked");
  (map.props.onSelectPoint as (id: string) => void)("second");
  assert.equal(selected, "second");
  (map.props.onDeselect as () => void)();
  assert.equal(selected, null);
  assert.equal(map.props.onStart, undefined);
  assert.equal(map.props.showDirections, false);
});
