import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { AccessibilityInfo, View } from "react-native";
import Animated from "react-native-reanimated";
import { useT } from "../i18n/I18nProvider.tsx";
import { useStyles } from "../theme/ThemeProvider.tsx";
import { MapSheetContent } from "./MapSheetContent.tsx";
import { MapSheetHandle, SHEET_SNAP_KEYS } from "./MapSheetHandle.tsx";
import type { CompactSheet, MapSheetSnap } from "./map-sheet-state.ts";
import { createMapSheetStyles, mapSheetFrameStyle } from "./map-sheet-styles.ts";
import { useMapSheetHeights } from "./use-map-sheet-heights.ts";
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
    <Animated.View pointerEvents="box-none" style={[styles.container, motion.animatedStyle]}>
      {/* Inside the moving frame's bounds: Android sends a touch on a control drawn outside its
          parent to the map underneath too, so the map tap closed the legend (#436). */}
      {controls ? (
        <View pointerEvents="box-none" style={styles.controls}>
          {controls}
        </View>
      ) : null}
      <View style={[styles.surface, mapSheetFrameStyle(heights.full)]}>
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
  const heights = useMapSheetHeights(availableHeight, compact);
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
