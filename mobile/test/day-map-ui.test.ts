import assert from "node:assert/strict";
import { test } from "node:test";
import type { InitialViewState } from "@maplibre/maplibre-react-native";
import { messages } from "@wolbachia/i18n";
import { darkTheme } from "@wolbachia/tokens";
import { dayInitialViewFor } from "../src/maps/map-geo.ts";
import type { LngLatPair, MapPoint } from "../src/maps/map-types.ts";
import { MAP_ACTIONS, MAP_STATUSES } from "../src/maps/task-map-presentation.ts";
import { createTranslate } from "../src/i18n/translate.ts";
import { ICON_PATHS } from "../src/ui/icon-paths.ts";
import { componentHarness, flattenStyle, minHeightOf } from "./support/m-09-render.ts";
import type { RenderNode } from "./support/m-09-render.ts";

const MATRIX = (["es-MX", "en"] as const).flatMap((locale) =>
  (["light", "dark"] as const).map((scheme) => ({ locale, scheme })),
);
const point = (overrides: Partial<MapPoint> = {}): MapPoint => ({
  id: "task-place",
  lat: 21,
  lng: -89.6,
  label: "OV-010",
  statusLabel: "Pending",
  tone: "info",
  icon: "clock",
  actionIcon: "location",
  actionLabel: "Place",
  status: "pending",
  isPending: true,
  isStartable: true,
  dueDate: "2026-11-30",
  ovitrapCode: "TRAP-010",
  lastCaptureTime: "2026-11-30T18:30:00Z",
  lastCaptureResult: "Eggs present",
  distanceM: 126,
  ...overrides,
});
const texts = (nodes: readonly RenderNode[]) =>
  nodes.filter((node) => node.type === "Text").map((node) => node.props.children);
const pressables = (nodes: readonly RenderNode[]) =>
  nodes.filter((node) => node.type === "Pressable");
const plain = (value: unknown): unknown => JSON.parse(JSON.stringify(value)) as unknown;
function renderedText(value: unknown): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map(renderedText).join("");
  if (!value || typeof value !== "object" || !("props" in value)) return "";
  const element = value as RenderNode;
  return typeof element.type === "function"
    ? renderedText(element.type(element.props))
    : renderedText(element.props.children);
}
function buttonLabeled(nodes: readonly RenderNode[], label: string): RenderNode {
  const button = pressables(nodes).find(
    (node) =>
      node.props.accessibilityLabel === label || renderedText(node.props.children) === label,
  );
  assert.ok(button, `Missing button: ${label}`);
  return button;
}
const REACT = {
  useCallback: (callback: unknown) => callback,
  memo: (component: unknown) => component,
  useMemo: (factory: () => unknown) => factory(),
  useState: (value: unknown) => [
    typeof value === "function" ? (value as () => unknown)() : value,
    () => undefined,
  ],
  useRef: (current: unknown) => ({ current }),
  useEffect: () => undefined,
};
const COMMON_STUBS = {
  react: REACT,
  "Skeleton.tsx": { Skeleton: "Skeleton" },
  "MapSheet.tsx": {
    MapSheet: (props: RenderNode["props"]) => ({
      type: "Sheet",
      props: { ...props, children: [props.controls, props.children, props.footer] },
    }),
  },
  "use-organization-time-zone.ts": { useOrganizationTimeZone: () => "America/Merida" },
  "android-navigation.ts": { androidNavigation: { launch: () => Promise.resolve() } },
  "MapCanvas.tsx": { MapCanvas: "NativeMap" },
  "use-map-tiles.ts": {
    useMapTiles: () => ({
      state: { kind: "ready", uri: "file:///map.pmtiles" },
      retry: () => undefined,
    }),
  },
};

void test("P10 native camera fits pending tasks independently of delivery and ignores the track extent", () => {
  const pending = point({ status: "done" });
  const second = point({ id: "task-check", lat: 21.01, lng: -89.59 });
  const completed = point({ id: "far-done", lat: 22, lng: -90, isPending: false });
  const { render } = componentHarness({
    locale: "en",
    scheme: "light",
    fontScale: 1.3,
    stubs: {
      react: REACT,
      "@maplibre/maplibre-react-native": { Map: "Map" },
      "map-tiles-cache.ts": { cachedTilesBounds: () => null },
      "MapCamera.tsx": { MapCamera: "Camera" },
      "MapLayers.tsx": { MapLayers: "Layers" },
    },
  });
  const camera = (points: readonly MapPoint[]) =>
    render("mobile/src/maps/MapCanvas.tsx", "MapCanvas", {
      points,
      zones: [],
      lines: [
        [
          [-100, 30],
          [-101, 31],
        ],
      ],
      selectedId: null,
      onSelectPoint: () => undefined,
      mapStyle: { version: 8, sources: {}, layers: [] },
      fitToPoints: true,
    }).find((node) => node.type === "Camera")?.props.view;
  assert.deepEqual(plain(camera([pending, second, completed])), {
    bounds: [-89.6, 21, -89.59, 21.01],
    padding: { top: 48, right: 48, bottom: 48, left: 48 },
  });
  assert.deepEqual(plain(camera([pending, completed])), { center: [-89.6, 21], zoom: 16 });
  assert.deepEqual(plain(camera([completed])), { center: [-90, 22], zoom: 16 });
  assert.deepEqual(dayInitialViewFor([], []), { center: [0, 0], zoom: 1 });
  // #461: an empty map fits the offline extract's own bounds, never a hard-coded city.
  const extent = [-89.74, 20.86, -89.52, 21.08] as const;
  assert.deepEqual(dayInitialViewFor([], [], { fallback: extent }), {
    bounds: [...extent],
    padding: { top: 48, right: 48, bottom: 48, left: 48 },
  });
});

interface CameraRequests {
  readonly locateCenter?: LngLatPair | null;
  readonly focus?: { center: LngLatPair; nonce: number } | null;
}

void test("camera fits delayed tasks once and explicit repeated locate requests center again", () => {
  const refs: { current: unknown }[] = [];
  let cursor = 0;
  let effects: (() => void)[] = [];
  const commands: unknown[] = [];
  const camera = {
    fitBounds: (...args: unknown[]) => commands.push(["fit", ...args]),
    jumpTo: (...args: unknown[]) => commands.push(["jump", ...args]),
    easeTo: (...args: unknown[]) => commands.push(["locate", ...args]),
  };
  const { render } = componentHarness({
    locale: "en",
    scheme: "light",
    fontScale: 1,
    stubs: {
      "@maplibre/maplibre-react-native": { Camera: "Camera" },
      react: {
        useRef: (initial: unknown) => {
          const index = cursor++;
          refs[index] ??= { current: initial };
          return refs[index];
        },
        useEffect: (effect: () => void) => {
          effects.push(effect);
        },
      },
    },
  });
  const draw = (
    view: InitialViewState,
    hasFitTargets: boolean,
    { locateCenter = null, focus = null }: CameraRequests = {},
  ) => {
    cursor = 0;
    effects = [];
    render("mobile/src/maps/MapCamera.tsx", "MapCamera", {
      view,
      hasFitTargets,
      locateCenter,
      focus,
      zoom: 12,
    });
    assert.ok(refs[0]);
    refs[0].current = camera;
    for (const effect of effects) effect();
  };
  draw(dayInitialViewFor([], []), false);
  assert.deepEqual(commands, []);
  draw(dayInitialViewFor([point()], []), true);
  assert.equal(commands.length, 1);
  draw(dayInitialViewFor([point({ status: "sent" })], []), true);
  assert.equal(commands.length, 1, "receipt changes do not override a panned camera");
  draw(dayInitialViewFor([point()], []), true, { locateCenter: [-89.7, 21.1] });
  draw(dayInitialViewFor([point()], []), true, { locateCenter: [-89.7, 21.1] });
  assert.equal(commands.length, 3);
  assert.deepEqual(plain(commands[2]), [
    "locate",
    { center: [-89.7, 21.1], zoom: 16, duration: 400 },
  ]);
  // "Next point" eases to the point (animated, never a jump) at street zoom, once per request.
  commands.length = 0;
  const target = { center: [-89.65, 21.05] as LngLatPair, nonce: 1, shiftDown: 0 };
  draw(dayInitialViewFor([point()], []), true, { focus: target });
  assert.deepEqual(plain(commands), [
    ["locate", { center: [-89.65, 21.05], zoom: 15, duration: 400 }],
  ]);
});

void test("P10 empty day stays a discreet inline message even before offline tiles are available", () => {
  for (const { locale, scheme } of MATRIX) {
    const t = createTranslate(locale);
    const { render } = componentHarness({
      locale,
      scheme,
      fontScale: 1.3,
      stubs: {
        ...COMMON_STUBS,
        "use-map-tiles.ts": {
          useMapTiles: () => ({ state: { kind: "loading" }, retry: () => undefined }),
        },
      },
    });
    const nodes = render("mobile/src/maps/MapView.tsx", "MapView", {
      points: [],
      emptyMessage: t("mobile.map.emptyDay"),
    });
    assert.ok(texts(nodes).includes(t("mobile.map.emptyDay")));
    assert.ok(!nodes.some((node) => node.type === "Modal"));
    assert.equal(
      nodes.find((node) => node.props.children === t("mobile.map.emptyDay"))?.props
        .accessibilityLiveRegion,
      "polite",
    );
  }
});

void test("point selection cycles co-located actions without map gestures; card actions use the selected identity", () => {
  for (const { locale, scheme } of MATRIX) {
    const t = createTranslate(locale);
    const points = [
      point({
        actionLabel: t("field.day.actionPlace"),
        statusLabel: t("mobile.map.statusPending"),
      }),
      point({ id: "task-check", actionLabel: t("field.day.actionCheck"), actionIcon: "search" }),
    ];
    let selectedId: string | null = null;
    const started: string[] = [];
    const launched: string[] = [];
    const { render } = componentHarness({
      locale,
      scheme,
      fontScale: 1.3,
      stubs: {
        ...COMMON_STUBS,
        "android-navigation.ts": {
          androidNavigation: {
            launch: (uri: string) => {
              launched.push(uri);
              return Promise.resolve();
            },
          },
        },
      },
    });
    const draw = () =>
      render("mobile/src/maps/MapView.tsx", "MapView", {
        points,
        selectedId,
        onSelectPoint: (id: string) => {
          selectedId = id;
        },
        onDeselect: () => {
          selectedId = null;
        },
        onStart: (id: string) => started.push(id),
      });
    const before = draw();
    (buttonLabeled(before, t("mobile.map.nextPoint")).props.onPress as () => void)();
    assert.equal(selectedId, "task-place");
    const selected = draw();
    const content = texts(selected);
    assert.ok(content.includes("OV-010"));
    assert.ok(
      content.some(
        (label) =>
          typeof label === "string" &&
          label.split(" · ").includes(t("mobile.map.distance", { value: "126" })),
      ),
    );
    assert.ok(!content.includes(t("mobile.map.ovitrap", { code: "TRAP-010" })));
    assert.ok(
      selected.some(
        (node) =>
          node.props.accessibilityLiveRegion === "polite" &&
          String(node.props.accessibilityLabel).includes("OV-010"),
      ),
    );
    (buttonLabeled(selected, t("field.day.start")).props.onPress as () => void)();
    (buttonLabeled(selected, t("mobile.map.go")).props.onPress as () => void)();
    assert.deepEqual(started, ["task-place"]);
    assert.equal(launched[0], "geo:21.000000,-89.600000?q=21.000000,-89.600000(OV-010)");
    (buttonLabeled(selected, t("mobile.map.nextPoint")).props.onPress as () => void)();
    assert.equal(selectedId, "task-check");
    (buttonLabeled(draw(), t("mobile.map.closePoint")).props.onPress as () => void)();
    assert.equal(selectedId, null);
    assert.ok(!texts(draw()).includes(t("mobile.map.ovitrap", { code: "TRAP-010" })));
    for (const node of selected.filter((candidate) => candidate.type === "Text")) {
      assert.equal(node.props.numberOfLines, undefined);
      assert.notEqual(node.props.allowFontScaling, false);
    }
  }
});

void test("expanding the point sheet reveals due date, ovitrap and last capture without truncating text", () => {
  for (const { locale, scheme } of MATRIX) {
    const t = createTranslate(locale);
    const { render } = componentHarness({ locale, scheme, fontScale: 1.3, stubs: COMMON_STUBS });
    const capturedAt = new Intl.DateTimeFormat(locale, {
      timeZone: "America/Merida",
      timeStyle: "short",
    }).format(new Date("2026-11-30T18:30:00Z"));
    const dueDate = new Intl.DateTimeFormat(locale, { timeZone: "UTC", dateStyle: "long" }).format(
      new Date("2026-11-30T12:00:00Z"),
    );
    const nodes = render("mobile/src/maps/MapTaskSheetContent.tsx", "MapTaskSheetContent", {
      points: [point()],
      point: point(),
      snap: "half",
      onSelect: () => undefined,
      onClose: () => undefined,
      onLegend: () => undefined,
    });
    const content = texts(nodes);
    assert.ok(content.includes(t("mobile.map.dueDate", { value: dueDate })));
    assert.ok(content.includes(t("mobile.map.ovitrap", { code: "TRAP-010" })));
    assert.ok(content.includes(t("mobile.map.lastCapture", { value: capturedAt })));
    assert.ok(content.includes("Eggs present"));
    for (const node of nodes.filter((candidate) => candidate.type === "Text")) {
      assert.equal(node.props.numberOfLines, undefined);
      assert.notEqual(node.props.allowFontScaling, false);
    }
  }
});

void test("filtering out the selected point clears its card and returns to the reachable legend", () => {
  const values: unknown[] = [];
  let cursor = 0;
  let effects: (() => void)[] = [];
  let selectedId: string | null = "task-place";
  let deselections = 0;
  const t = createTranslate("es-MX");
  const points = [point(), point({ id: "sent", label: "OV-011", status: "sent" })];
  const { render } = componentHarness({
    locale: "es-MX",
    scheme: "dark",
    fontScale: 1.3,
    stubs: {
      ...COMMON_STUBS,
      react: {
        ...REACT,
        useEffect: (effect: () => void) => {
          effects.push(effect);
        },
        useState: (initial: unknown) => {
          const index = cursor++;
          if (!(index in values))
            values[index] = typeof initial === "function" ? (initial as () => unknown)() : initial;
          return [
            values[index],
            (next: unknown) => {
              values[index] =
                typeof next === "function"
                  ? (next as (current: unknown) => unknown)(values[index])
                  : next;
            },
          ];
        },
      },
    },
  });
  const deselect = () => {
    selectedId = null;
    deselections += 1;
  };
  const draw = () => {
    cursor = 0;
    effects = [];
    const nodes = render("mobile/src/maps/MapView.tsx", "MapView", {
      points,
      selectedId,
      onDeselect: deselect,
      onSelectPoint: (id: string) => {
        selectedId = id;
      },
    });
    for (const effect of effects) effect();
    return nodes;
  };
  const before = draw();
  assert.ok(texts(before).includes("OV-010"));
  (buttonLabeled(before, `${t("mobile.map.statusSent")}, 1`).props.onPress as () => void)();
  draw();
  const after = draw();
  const map = after.find((node) => node.type === "NativeMap");
  assert.ok(map);
  assert.deepEqual(plain((map.props.points as readonly MapPoint[]).map(({ id }) => id)), ["sent"]);
  assert.equal(map.props.selectedId, null);
  assert.equal(selectedId, null);
  assert.equal(deselections, 1);
  assert.ok(!texts(after).includes("OV-010"));
  assert.ok(buttonLabeled(after, t("mobile.map.nextPoint")));
  // The legend is a separate floating card now: the sheet offers the next point, not help text.
  assert.ok(!texts(after).includes(t("mobile.map.statuses")));
});

void test("street markers retain status/action glyphs and stop empty-map deselection", () => {
  let selected: string | null = null;
  let stopped = false;
  const { render } = componentHarness({
    locale: "en",
    scheme: "dark",
    fontScale: 1.3,
    stubs: {
      react: REACT,
      "@maplibre/maplibre-react-native": { ViewAnnotation: "ViewAnnotation" },
    },
  });
  const target = point({ statusLabel: "Sent", tone: "success", icon: "cloudOk", status: "sent" });
  const nodes = render("mobile/src/maps/MapPointMarkers.tsx", "MapPointMarkers", {
    points: [target],
    selectedId: null,
    onSelect: (id: string) => {
      selected = id;
    },
  });
  const button = pressables(nodes)[0];
  assert.ok(button);
  assert.equal(button.props.accessibilityLabel, "OV-010, Place, Sent");
  assert.ok(minHeightOf(button) >= 48);
  assert.ok(
    nodes.some(
      (node) =>
        flattenStyle(node.props.style).backgroundColor === darkTheme.color.status.success.bg,
    ),
  );
  const glyphs = nodes.filter((node) => node.type === "Path").map((node) => node.props.d);
  assert.deepEqual(plain(glyphs), [ICON_PATHS.cloudOk, ICON_PATHS.location]);
  const annotation = nodes.find((node) => node.type === "ViewAnnotation");
  (annotation?.props.onPress as (event: { stopPropagation: () => void }) => void)({
    stopPropagation: () => {
      stopped = true;
    },
  });
  assert.equal(selected, target.id);
  assert.equal(stopped, true);
});

void test("overview draws only patterned layer dots, even for selected points; street zoom draws only annotations", () => {
  const { render } = componentHarness({
    locale: "en",
    scheme: "dark",
    fontScale: 1.3,
    stubs: {
      react: REACT,
      "MapZoneLayers.tsx": { MapZoneLayers: "Zones" },
      "MapTrackLine.tsx": { MapTrackLine: "Tracks" },
      "MapUserLocation.tsx": { MapUserLocation: "User" },
      "MapPointDots.tsx": { MapPointDots: "Dots" },
      "MapPointMarkers.tsx": { MapPointMarkers: "Markers" },
    },
  });
  for (const zoom of [12, 14.99, 15, 16]) {
    const nodes = render("mobile/src/maps/MapLayers.tsx", "MapLayers", {
      points: [point()],
      zones: [],
      lines: [],
      selectedId: "task-place",
      zoom,
      onSelectPoint: () => undefined,
    });
    assert.equal(
      nodes.some((node) => node.type === "Dots"),
      zoom < 15,
    );
    assert.equal(
      nodes.some((node) => node.type === "Markers"),
      zoom >= 15,
    );
  }
});

void test("overview layer patterns distinguish all statuses without relying on color in either theme", () => {
  for (const scheme of ["light", "dark"] as const) {
    const { render } = componentHarness({
      locale: "en",
      scheme,
      fontScale: 1.3,
      stubs: {
        react: REACT,
        "@maplibre/maplibre-react-native": { Layer: "Layer", GeoJSONSource: "Source" },
      },
    });
    const targets = Object.entries(MAP_STATUSES).map(([status, state]) =>
      point({
        id: status,
        status: status as MapPoint["status"],
        tone: state.tone,
      }),
    );
    const nodes = render("mobile/src/maps/MapPointDots.tsx", "MapPointDots", { points: targets });
    const source = nodes.find((node) => node.type === "Source");
    const features = source?.props.data as {
      features: { properties: { color: string; status: string } }[];
    };
    assert.deepEqual(
      features.features.map((feature) => feature.properties.status),
      Object.keys(MAP_STATUSES),
    );
    const patterns = targets.map((target) =>
      nodes
        .filter((node) => {
          if (node.type !== "Layer" || node.props.filter === undefined) return false;
          const filter = node.props.filter as [string, unknown, [string, string[]]];
          return filter[2][1].includes(target.id);
        })
        .map((node) => (node.props.paint as Record<string, unknown>)["circle-translate"]),
    );
    // Pending is a ring and done is a disk, so their shared absence of extra dots remains distinct.
    const signatures = patterns.map((marks, index) =>
      JSON.stringify([targets[index]?.status === "done", marks]),
    );
    assert.equal(new Set(signatures).size, Object.keys(MAP_STATUSES).length);
    assert.equal(
      nodes.filter((node) => node.type === "Layer").every((node) => node.props.type === "circle"),
      true,
    );
  }
});

void test("legend starts collapsed and explains each shared status/action in both themes and locales", () => {
  for (const { locale, scheme } of MATRIX) {
    let isExpanded = false;
    const { render } = componentHarness({
      locale,
      scheme,
      fontScale: 1.3,
      stubs: {
        react: {
          useState: () => [
            isExpanded,
            (next: boolean) => {
              isExpanded = next;
            },
          ],
        },
      },
    });
    const draw = () => render("mobile/src/maps/MapLegend.tsx", "MapLegend", {});
    assert.deepEqual(texts(draw()), [messages[locale]["mobile.map.legend"]]);
    const toggle = pressables(draw())[0];
    assert.ok(toggle && minHeightOf(toggle) >= 48);
    (toggle.props.onPress as () => void)();
    const content = texts(draw());
    for (const entry of [...Object.values(MAP_STATUSES), ...Object.values(MAP_ACTIONS)])
      assert.ok(content.includes(messages[locale][entry.key]));
    assert.equal(
      (pressables(draw())[0]?.props.accessibilityState as { expanded: boolean }).expanded,
      true,
    );
    (pressables(draw())[0]?.props.onPress as () => void)();
    assert.deepEqual(texts(draw()), [messages[locale]["mobile.map.legend"]]);
  }
});

void test("Android annotations refresh their bitmap after same-size status and glyph changes", () => {
  let refreshes = 0;
  let effect = (): void => undefined;
  const annotation = {
    current: {
      refresh: () => {
        refreshes += 1;
      },
    },
  };
  const { render } = componentHarness({
    locale: "en",
    scheme: "light",
    fontScale: 1,
    stubs: {
      "@maplibre/maplibre-react-native": { ViewAnnotation: "ViewAnnotation" },
      react: {
        useRef: () => annotation,
        useEffect: (next: () => void) => {
          effect = next;
        },
      },
    },
  });
  const draw = (target: MapPoint) =>
    render("mobile/src/maps/MapPointMarker.tsx", "MapPointMarker", {
      point: target,
      hasLabel: false,
      isSelected: false,
      onSelect: () => undefined,
    });
  const initial = draw(point());
  assert.equal(initial.find((node) => node.type === "ViewAnnotation")?.props.ref, annotation);
  effect();
  const received = draw(
    point({ icon: "cloudOk", tone: "success", statusLabel: "Sent", status: "sent" }),
  );
  effect();
  assert.equal(refreshes, 2);
  assert.equal(pressables(initial)[0]?.props.accessibilityLabel, "OV-010, Place, Pending");
  assert.equal(pressables(received)[0]?.props.accessibilityLabel, "OV-010, Place, Sent");
});

void test("locate is a 48dp named control and empty native-map press clears selection", () => {
  let locations = 0;
  let clears = 0;
  const { render } = componentHarness({
    locale: "es-MX",
    scheme: "light",
    fontScale: 1.3,
    stubs: {
      ...COMMON_STUBS,
      "MapCamera.tsx": { MapCamera: "Camera" },
      "MapLayers.tsx": { MapLayers: "Layers" },
      "@maplibre/maplibre-react-native": { Map: "Map" },
      "map-tiles-cache.ts": { cachedTilesBounds: () => null },
    },
  });
  const locate = pressables(
    render("mobile/src/maps/MapLocateButton.tsx", "MapLocateButton", {
      onLocate: () => {
        locations += 1;
      },
    }),
  )[0];
  assert.ok(locate);
  assert.equal(locate.props.accessibilityLabel, messages["es-MX"]["mobile.map.locate"]);
  assert.equal(flattenStyle(locate.props.style).height, 48);
  (locate.props.onPress as () => void)();
  assert.equal(locations, 1);
  const map = render("mobile/src/maps/MapCanvas.tsx", "MapCanvas", {
    points: [point()],
    zones: [],
    lines: [],
    selectedId: "task-place",
    onSelectPoint: () => undefined,
    onDeselect: () => {
      clears += 1;
    },
    mapStyle: { version: 8, sources: {}, layers: [] },
  }).find((node) => node.type === "Map");
  (map?.props.onPress as () => void)();
  assert.equal(clears, 1);
});
