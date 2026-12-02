import assert from "node:assert/strict";
import { test } from "node:test";
import { createTranslate } from "../src/i18n/translate.ts";
import { lightTheme } from "@wolbachia/tokens";
import { mapSheetHeights } from "../src/maps/map-sheet-state.ts";
import type { MapSheetSnap } from "../src/maps/map-sheet-state.ts";
import { componentHarness, flattenStyle, minHeightOf } from "./support/m-09-render.ts";

void test("sheet detents have localized adjustable actions and 48 dp controls without requiring a drag", () => {
  for (const locale of ["es-MX", "en"] as const) {
    const selected: MapSheetSnap[] = [];
    const harness = componentHarness({ locale, scheme: "dark", fontScale: 1.3 });
    const nodes = harness.render("mobile/src/maps/MapSheetHandle.tsx", "MapSheetHandle", {
      snap: "half",
      onSnapChange: (snap: MapSheetSnap) => selected.push(snap),
      panHandlers: {},
    });
    const handle = nodes.find(({ props }) => props.accessibilityRole === "adjustable");
    const collapse = nodes.find(({ props }) => props.accessibilityRole === "button");
    assert.ok(handle && collapse);
    assert.equal(
      (handle.props.accessibilityValue as { text: string }).text,
      createTranslate(locale)("mobile.map.sheetHalf"),
    );
    assert.ok(minHeightOf(handle) >= 48 && minHeightOf(collapse) >= 48);
    (handle.props.onAccessibilityAction as (event: unknown) => void)({
      nativeEvent: { actionName: "increment" },
    });
    (handle.props.onAccessibilityAction as (event: unknown) => void)({
      nativeEvent: { actionName: "decrement" },
    });
    (collapse.props.onPress as () => void)();
    assert.deepEqual(selected, ["full", "peek", "peek"]);
  }
});

void test("the persistent sheet keeps map space touchable and places floating controls on its moving frame", () => {
  const harness = componentHarness({
    locale: "es-MX",
    scheme: "light",
    fontScale: 1.3,
    stubs: {
      react: {
        useMemo: (factory: () => unknown) => factory(),
        useEffect: () => undefined,
        useRef: (current: unknown) => ({ current }),
        useState: (value: unknown) => [value, () => undefined],
      },
      "react-native-reanimated": { __esModule: true, default: { View: "AnimatedView" } },
      "ThemeProvider.tsx": {
        useTheme: () => ({ theme: lightTheme, scheme: "light", textScale: 1 }),
        useStyles: (factory: (theme: typeof lightTheme) => unknown) => factory(lightTheme),
      },
      "use-map-sheet-motion.ts": {
        useMapSheetMotion: () => ({
          animatedStyle: { transform: [{ translateY: 216 }] },
          panHandlers: {},
        }),
      },
    },
  });
  const nodes = harness.render("mobile/src/maps/MapSheet.tsx", "MapSheet", {
    availableHeight: 640,
    snap: "half",
    onSnapChange: () => undefined,
    children: "point details",
    controls: "locate and legend",
  });
  const movingFrame = nodes.find(({ type }) => type === "AnimatedView");
  assert.ok(movingFrame);
  assert.equal(movingFrame.props.pointerEvents, "box-none");
  // The frame wraps its controls; the surface below them carries the detent height.
  assert.equal(flattenStyle(movingFrame.props.style).height, undefined);
  const surface = nodes.find(
    ({ props }) => Number(flattenStyle(props.style).height) === mapSheetHeights(640, 1.3).full,
  );
  assert.ok(surface && surface !== movingFrame);
  const body = nodes.find(({ type }) => type === "ScrollView");
  assert.ok(body);
  assert.ok(Number(flattenStyle(body.props.style).height) > 0);
  assert.ok(Number(flattenStyle(body.props.style).height) + 48 <= mapSheetHeights(640, 1.3).half);
  const controls = nodes.find(({ props }) => props.children === "locate and legend");
  assert.ok(controls);
  // #436: drawn outside its parent's bounds (absolute, bottom 100%), a control's touch also
  // reached the native map below on Android; the delayed map tap closed the legend it opened.
  const placement = flattenStyle(controls.props.style);
  assert.notEqual(placement.position, "absolute");
  assert.equal(placement.bottom, undefined);
  assert.equal(controls.props.pointerEvents, "box-none");
  // Depth-first: the controls sit inside the moving frame, in flow above the surface.
  assert.ok(nodes.indexOf(movingFrame) < nodes.indexOf(controls));
  assert.ok(nodes.indexOf(controls) < nodes.indexOf(surface));
  assert.ok(!nodes.some(({ type }) => type === "Modal"));
});

void test("quick actions remain outside the bounded scroll viewport at peek", () => {
  let footerHeight = 56;
  const harness = componentHarness({
    locale: "es-MX",
    scheme: "light",
    fontScale: 1.3,
    stubs: {
      react: {
        useState: () => [
          footerHeight,
          (height: number) => {
            footerHeight = height;
          },
        ],
      },
    },
  });
  const draw = () =>
    harness.render("mobile/src/maps/MapSheetContent.tsx", "MapSheetContent", {
      height: 256,
      children: "point details",
      footer: "quick actions",
    });
  for (const measuredHeight of [56, 140]) {
    const nodes = draw();
    const footer = nodes.find(({ props }) => props.children === "quick actions");
    assert.ok(footer);
    (footer.props.onLayout as (event: unknown) => void)({
      nativeEvent: { layout: { height: measuredHeight } },
    });
    const measuredNodes = draw();
    const body = measuredNodes.find(({ type }) => type === "ScrollView");
    assert.ok(body);
    assert.ok(Number(flattenStyle(body.props.style).height) >= 0);
    assert.ok(Number(flattenStyle(body.props.style).height) + measuredHeight + 48 <= 256);
    assert.equal(flattenStyle(body.props.style).flexGrow, 0);
    assert.equal(body.props.children, "point details", "footer remains outside the scroll subtree");
  }
});
