import assert from "node:assert/strict";
import { test } from "node:test";
import type { PanResponderCallbacks } from "react-native";
import type { useMapSheetMotion } from "../src/maps/use-map-sheet-motion.ts";
import { componentHarness } from "./support/m-09-render.ts";

type Options = Parameters<typeof useMapSheetMotion>[0];
const HEIGHTS = { peek: 240, half: 400, full: 560 };

/** Drives the real hook with persistent hook slots and a manually settled native animation. */
function motionHarness(isReduced = false) {
  const slots: unknown[] = [];
  let cursor = 0,
    position = 0;
  let handlers: PanResponderCallbacks = {};
  let pending: { target: number; finish: (finished: boolean) => void } | undefined;
  const effects: (() => void)[] = [];
  const translateY = {
    get: () => position,
    set: (value: number) => {
      position = value;
    },
  };
  const memo = (factory: () => unknown, deps: readonly unknown[]) => {
    const index = cursor++;
    const previous = slots[index] as { deps: readonly unknown[]; value: unknown } | undefined;
    if (!previous || deps.some((value, offset) => value !== previous.deps[offset]))
      slots[index] = { deps, value: factory() };
    return (slots[index] as { value: unknown }).value;
  };
  const { invoke } = componentHarness({
    locale: "en",
    scheme: "light",
    fontScale: 1,
    stubs: {
      react: {
        useRef: (current: unknown) => {
          const index = cursor++;
          return (slots[index] ??= { current });
        },
        useMemo: memo,
        useEffect: (effect: () => void, deps: readonly unknown[]) =>
          memo(() => {
            effects.push(effect);
          }, deps),
      },
      "react-native": {
        PanResponder: {
          create: (callbacks: PanResponderCallbacks) => {
            handlers = callbacks;
            return { panHandlers: callbacks };
          },
        },
      },
      "react-native-reanimated": {
        useSharedValue: (initial: number) =>
          memo(() => {
            position = initial;
            return translateY;
          }, []),
        useAnimatedStyle: (factory: () => unknown) => factory(),
        useAnimatedReaction: () => undefined,
        ReduceMotion: { System: "system" },
        cancelAnimation: () => {
          pending?.finish(false);
          pending = undefined;
        },
        withTiming: (
          target: number,
          config: { reduceMotion: string },
          finish: (finished: boolean) => void = () => undefined,
        ) => {
          assert.equal(config.reduceMotion, "system");
          if (isReduced) {
            position = target;
            finish(true);
            return target;
          }
          pending = { target, finish };
          return position;
        },
      },
      "react-native-worklets": {
        scheduleOnRN: (callback: (height: number) => void, height: number) => {
          callback(height);
        },
      },
    },
  });
  const gesture = (name: keyof PanResponderCallbacks, dy = 0) => {
    const callback = handlers[name] as (
      event: unknown,
      gesture: { dy: number; dx: number },
    ) => void;
    callback({}, { dy, dx: 0 });
  };
  return {
    draw: (options: Options) => {
      cursor = 0;
      const result = invoke(
        "mobile/src/maps/use-map-sheet-motion.ts",
        "useMapSheetMotion",
        options as unknown as Record<string, unknown>,
      );
      effects.splice(0).forEach((effect) => {
        effect();
      });
      return result as ReturnType<typeof useMapSheetMotion>;
    },
    gesture,
    position: () => position,
    finish: () => {
      if (pending) {
        position = pending.target;
        pending.finish(true);
        pending = undefined;
      }
    },
  };
}

void test("first real layout reports peek immediately without animating through the full inset", () => {
  const harness = motionHarness();
  const insets: number[] = [];
  const options: Options = {
    snap: "peek",
    heights: HEIGHTS,
    onSnapChange: () => undefined,
    onVisibleHeightChange: (height) => insets.push(height),
  };
  harness.draw({ ...options, heights: { peek: 0, half: 0, full: 0 } });
  assert.deepEqual(insets, []);
  harness.draw(options);
  assert.equal(harness.position(), 320);
  assert.deepEqual(insets, [240]);
});

void test("a rerender preserves the responder and accumulated drag, using the latest snap callback", () => {
  const harness = motionHarness();
  const selected: string[] = [],
    insets: number[] = [];
  const options: Options = {
    snap: "peek",
    heights: HEIGHTS,
    onSnapChange: () => selected.push("stale"),
    onVisibleHeightChange: (height) => insets.push(height),
  };
  const first = harness.draw(options);
  harness.gesture("onPanResponderGrant");
  harness.gesture("onPanResponderMove", -80);
  assert.equal(harness.position(), 240);
  const second = harness.draw({
    ...options,
    heights: { ...HEIGHTS },
    onSnapChange: (snap) => selected.push(snap),
  });
  assert.equal(second.panHandlers, first.panHandlers);
  harness.gesture("onPanResponderMove", -160);
  assert.equal(harness.position(), 160);
  assert.deepEqual(insets, [240], "drag frames never update React camera padding");
  harness.gesture("onPanResponderRelease");
  assert.deepEqual(selected, ["half"]);
});

void test("only a finished snap publishes its inset; cancelled and reduced motion paths stay correct", () => {
  for (const isReduced of [false, true]) {
    const harness = motionHarness(isReduced);
    const insets: number[] = [];
    const options: Options = {
      snap: "peek",
      heights: HEIGHTS,
      onSnapChange: () => undefined,
      onVisibleHeightChange: (height) => insets.push(height),
    };
    harness.draw(options);
    harness.draw({ ...options, snap: "half" });
    if (!isReduced) {
      assert.deepEqual(insets, [240]);
      harness.gesture("onPanResponderGrant");
      assert.deepEqual(insets, [240], "cancelled animations cannot publish an inset");
      harness.draw({ ...options, snap: "full" });
      harness.finish();
    }
    assert.equal(harness.position(), isReduced ? 160 : 0);
    assert.deepEqual(insets, isReduced ? [240, 400] : [240, 560]);
  }
});
