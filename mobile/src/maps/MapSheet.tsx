import { useEffect, useMemo, useRef } from "react";
import type { ReactNode } from "react";
import { AccessibilityInfo, PixelRatio, View } from "react-native";
import Animated from "react-native-reanimated";
import { useT } from "../i18n/I18nProvider.tsx";
import { useStyles, useTheme } from "../theme/ThemeProvider.tsx";
import { MapSheetContent } from "./MapSheetContent.tsx";
import { MapSheetHandle, SHEET_SNAP_KEYS } from "./MapSheetHandle.tsx";
import { mapSheetHeights } from "./map-sheet-state.ts";
import type { CompactSheet, MapSheetSnap } from "./map-sheet-state.ts";
import { createMapSheetStyles, mapSheetFrameStyle } from "./map-sheet-styles.ts";
import { useMapSheetMotion } from "./use-map-sheet-motion.ts";

export interface MapSheetProps {
  readonly snap: MapSheetSnap;
  readonly onSnapChange: (snap: MapSheetSnap) => void;
  readonly availableHeight: number;
  readonly children: ReactNode;
  readonly controls?: ReactNode;
  readonly footer?: ReactNode;
  readonly onVisibleHeightChange?: (height: number) => void;
  /** One-row peek for the full-screen map; omitted keeps the classic peek. */
  readonly compact?: CompactSheet;
}

/** Persistent, nonmodal details: map interaction and TalkBack remain available above it. */
export function MapSheet({
  children,
  controls,
  footer,
  availableHeight,
  compact,
  ...options
}: MapSheetProps) {
  const { styles, heights, motion } = useSheetLayout({ ...options, availableHeight, compact });
  useAnnounceSheetSnap(options.snap);
  return (
    <Animated.View
      pointerEvents="box-none"
      style={[styles.container, mapSheetFrameStyle(heights.full), motion.animatedStyle]}
    >
      {controls ? (
        <View pointerEvents="box-none" style={styles.controls}>
          {controls}
        </View>
      ) : null}
      <View style={styles.surface}>
        <MapSheetHandle {...options} panHandlers={motion.panHandlers} />
        <MapSheetContent height={heights[options.snap]} footer={footer}>
          {children}
        </MapSheetContent>
      </View>
    </Animated.View>
  );
}

function useSheetLayout({
  availableHeight,
  compact,
  ...options
}: Omit<MapSheetProps, "children" | "controls" | "footer">) {
  const styles = useStyles(createMapSheetStyles);
  const { textScale } = useTheme();
  const effectiveScale = Math.max(1, PixelRatio.getFontScale()) * textScale;
  const heights = useMemo(
    () => mapSheetHeights(availableHeight, effectiveScale, compact),
    [availableHeight, effectiveScale, compact],
  );
  const motion = useMapSheetMotion({ ...options, heights });
  return { styles, heights, motion };
}

function useAnnounceSheetSnap(snap: MapSheetSnap) {
  const t = useT();
  const previous = useRef(snap);
  useEffect(() => {
    if (previous.current !== snap)
      AccessibilityInfo.announceForAccessibility(t(SHEET_SNAP_KEYS[snap]));
    previous.current = snap;
  }, [snap, t]);
}
