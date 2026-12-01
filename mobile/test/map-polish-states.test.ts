import assert from "node:assert/strict";
import { test } from "node:test";
import { messages } from "@wolbachia/i18n";
import { componentHarness } from "./support/m-09-render.ts";

void test("no downloaded map keeps the list fallback reachable in both locales and themes at 130%", () => {
  for (const locale of ["es-MX", "en"] as const)
    for (const scheme of ["light", "dark"] as const) {
      let lists = 0,
        retries = 0;
      const { render } = componentHarness({ locale, scheme, fontScale: 1.3 });
      const nodes = render("mobile/src/maps/MapUnavailable.tsx", "MapUnavailable", {
        isLoading: false,
        onViewList: () => {
          lists++;
        },
        onRetry: () => {
          retries++;
        },
      });
      const content = nodes
        .filter((node) => node.type === "Text")
        .map((node) => node.props.children);
      assert.ok(content.includes(messages[locale]["mobile.map.unavailable"]));
      assert.ok(content.includes(messages[locale]["mobile.map.viewList"]));
      assert.ok(nodes.some((node) => node.type === "ScrollView"));
      const controls = nodes.filter((node) => node.type === "Pressable");
      (controls[0]?.props.onPress as () => void)();
      (controls[1]?.props.onPress as () => void)();
      assert.equal(lists, 1);
      assert.equal(retries, 1);
    }
});

void test("the native viewport follows sheet height and waits for measurement before fitting once", () => {
  let effects: (() => void)[] = [];
  const fits: unknown[] = [];
  const cameraRef = { current: { fitBounds: (...args: unknown[]) => fits.push(args) } };
  const hasFitted = { current: false };
  const { render } = componentHarness({
    locale: "en",
    scheme: "light",
    fontScale: 1,
    stubs: {
      react: {
        useMemo: (factory: () => unknown) => factory(),
        useState: (value: unknown) => [value, () => undefined],
        useRef: (initial: unknown) => {
          if (initial === false) return hasFitted;
          return initial === null ? cameraRef : { current: initial };
        },
        useEffect: (effect: () => void) => effects.push(effect),
      },
      "@maplibre/maplibre-react-native": { Map: "Map", Camera: "Camera" },
      "MapLayers.tsx": { MapLayers: "Layers" },
    },
  });
  const draw = (bottomPadding: number, latitude = 21) => {
    effects = [];
    const nodes = render("mobile/src/maps/MapCanvas.tsx", "MapCanvas", {
      points: [
        { id: "a", lng: -90, lat: 20, isPending: true },
        { id: "b", lng: -89, lat: latitude, isPending: true },
      ],
      zones: [],
      lines: [],
      selectedId: null,
      onSelectPoint: () => undefined,
      fitToPoints: true,
      bottomPadding,
    });
    for (const effect of effects) effect();
    return nodes;
  };
  assert.ok(!draw(0).some(({ type }) => type === "Camera"));
  assert.equal(fits.length, 0);
  for (const height of [256, 400]) {
    const nodes = draw(height, 22);
    const map = nodes.find(({ type }) => type === "Map");
    const camera = nodes.find(({ type }) => type === "Camera");
    assert.equal((map?.props.contentInset as { bottom: number }).bottom, height);
    assert.ok(camera);
    assert.equal(camera.props.padding, undefined, "the sheet inset is applied only once");
  }
  assert.equal(fits.length, 1);
  assert.equal(((fits[0] as unknown[])[1] as { padding: { bottom: number } }).padding.bottom, 48);
});
