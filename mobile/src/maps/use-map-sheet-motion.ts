import { useEffect, useMemo, useRef } from "react";
import { PanResponder } from "react-native";
import {
  cancelAnimation,
  ReduceMotion,
  useAnimatedReaction,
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

/** Transform-only animation keeps the map and the controls usable without a scrim. */
export function useMapSheetMotion(options: Options) {
  const { snap, heights, onVisibleHeightChange } = options;
  const translateY = useSharedValue(heights.full - heights[snap]);
  useEffect(() => {
    translateY.set(
      withTiming(heights.full - heights[snap], {
        duration: SHEET_ANIMATION_MS,
        reduceMotion: ReduceMotion.System,
      }),
    );
  }, [heights, snap, translateY]);
  useAnimatedReaction(
    () => Math.round(Math.max(0, Math.min(heights.full, heights.full - translateY.get()))),
    (height, previous) => {
      if (height !== previous && onVisibleHeightChange) scheduleOnRN(onVisibleHeightChange, height);
    },
    [heights.full, onVisibleHeightChange, translateY],
  );
  const animatedStyle = useAnimatedStyle(
    () => ({ transform: [{ translateY: translateY.get() }] }),
    [translateY],
  );
  const panHandlers = useSheetPan({ ...options, translateY });
  return { animatedStyle, panHandlers };
}

interface PanOptions extends Pick<Options, "heights" | "onSnapChange"> {
  readonly translateY: SharedValue<number>;
}

function useSheetPan({ translateY, heights, onSnapChange }: PanOptions) {
  const origin = useRef(0);
  return useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gesture) =>
          Math.abs(gesture.dy) > DRAG_THRESHOLD && Math.abs(gesture.dy) > Math.abs(gesture.dx),
        onPanResponderGrant: () => {
          cancelAnimation(translateY);
          origin.current = translateY.get();
        },
        onPanResponderMove: (_, gesture) => {
          translateY.set(
            Math.max(0, Math.min(heights.full - heights.peek, origin.current + gesture.dy)),
          );
        },
        onPanResponderRelease: () => {
          settleSheet({ translateY, heights, onSnapChange });
        },
        onPanResponderTerminate: () => {
          settleSheet({ translateY, heights, onSnapChange });
        },
      }).panHandlers,
    [heights, onSnapChange, translateY],
  );
}

function settleSheet({ translateY, heights, onSnapChange }: PanOptions) {
  const snap = nearestSheetSnap(heights.full - translateY.get(), heights);
  translateY.set(
    withTiming(heights.full - heights[snap], {
      duration: SHEET_ANIMATION_MS,
      reduceMotion: ReduceMotion.System,
    }),
  );
  onSnapChange(snap);
}
