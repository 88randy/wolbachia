import { useEffect, useRef } from "react";
import { PanResponder } from "react-native";
import {
  cancelAnimation,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import type { SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { nearestSheetSnap } from "./map-sheet-state.ts";
import type { MapSheetSnap } from "./map-sheet-state.ts";

const SHEET_ANIMATION_MS = 200;
const DRAG_THRESHOLD = 8;

interface Options {
  readonly snap: MapSheetSnap;
  readonly heights: Record<MapSheetSnap, number>;
  readonly onSnapChange: (snap: MapSheetSnap) => void;
  readonly onVisibleHeightChange?: (height: number) => void;
}

interface MotionOptions extends Options {
  readonly translateY: SharedValue<number>;
}

/** Only settled insets cross to React; animation and dragging never rerender map markers. */
export function useMapSheetMotion(options: Options) {
  const translateY = useSharedValue(0);
  const latest = useRef({ ...options, translateY });
  latest.current = { ...options, translateY };
  useSheetPosition(latest);
  const animatedStyle = useAnimatedStyle(
    () => ({ transform: [{ translateY: translateY.get() }] }),
    [translateY],
  );
  const panHandlers = useSheetPan(latest);
  return { animatedStyle, panHandlers };
}

function useSheetPosition(latest: { current: MotionOptions }) {
  const hasMeasured = useRef(false);
  const {
    heights: { full, half, peek },
    snap,
    translateY,
  } = latest.current;
  useEffect(() => {
    if (full <= 0) return;
    if (!hasMeasured.current) {
      hasMeasured.current = true;
      translateY.set(full - peek);
      latest.current.onVisibleHeightChange?.(peek);
      return;
    }
    animateSheet(latest.current);
  }, [full, half, peek, snap, translateY, latest]);
}

function animateSheet({ translateY, heights, snap, onVisibleHeightChange }: MotionOptions) {
  const height = heights[snap];
  translateY.set(
    withTiming(
      heights.full - height,
      { duration: SHEET_ANIMATION_MS, reduceMotion: ReduceMotion.System },
      (finished) => {
        if (finished && onVisibleHeightChange) scheduleOnRN(onVisibleHeightChange, height);
      },
    ),
  );
}

function useSheetPan(latest: { current: MotionOptions }) {
  const origin = useRef(0);
  const responder = useRef<ReturnType<typeof PanResponder.create> | null>(null);
  responder.current ??= PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) =>
      Math.abs(gesture.dy) > DRAG_THRESHOLD && Math.abs(gesture.dy) > Math.abs(gesture.dx),
    onPanResponderGrant: () => {
      cancelAnimation(latest.current.translateY);
      origin.current = latest.current.translateY.get();
    },
    onPanResponderMove: (_, gesture) => {
      const { heights, translateY } = latest.current;
      translateY.set(
        Math.max(0, Math.min(heights.full - heights.peek, origin.current + gesture.dy)),
      );
    },
    onPanResponderRelease: () => {
      settleSheet(latest.current);
    },
    onPanResponderTerminate: () => {
      settleSheet(latest.current);
    },
  });
  return responder.current.panHandlers;
}

function settleSheet(options: MotionOptions) {
  const { translateY, heights, onSnapChange } = options;
  const snap = nearestSheetSnap(heights.full - translateY.get(), heights);
  if (snap === options.snap) animateSheet(options);
  onSnapChange(snap);
}
