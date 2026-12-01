import { createElement } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { spacing } from "@wolbachia/tokens";
import { useTheme } from "../src/theme/ThemeProvider.tsx";
import { MapMarkerContent } from "../src/maps/MapMarkerContent.tsx";
import { MapUnavailable } from "../src/maps/MapUnavailable.tsx";

const styles = StyleSheet.create({
  canvas: { flex: 1 },
  background: { ...StyleSheet.absoluteFillObject },
  grid: { flexDirection: "row", flexWrap: "wrap", padding: spacing[2] },
});

/** Synthetic browser canvas only; the sheet and all its controls remain production components. */
export function MapViewport(props) {
  const { theme } = useTheme();
  if (new URLSearchParams(globalThis.location.search).has("offline"))
    return createElement(
      View,
      { style: [styles.canvas, { paddingBottom: props.bottomPadding ?? 0 }] },
      createElement(MapUnavailable, {
        isLoading: false,
        onRetry: () => undefined,
        onViewList: props.onViewList,
      }),
    );
  return createElement(
    View,
    { style: [styles.canvas, { backgroundColor: theme.color.surfaceMuted }] },
    createElement(Pressable, {
      style: styles.background,
      onPress: props.onDeselect,
      accessibilityLabel: "Synthetic map background",
    }),
    createElement(
      View,
      { style: styles.grid, pointerEvents: "box-none" },
      props.points.map((point) =>
        createElement(MapMarkerContent, {
          key: point.id,
          point,
          isSelected: point.id === props.selectedId,
          hasLabel: point.id === props.selectedId,
          onSelect: props.onSelectPoint,
        }),
      ),
    ),
  );
}

// Browser-only ports: no app services, native permissions, navigation or writes.
export const useOrganizationTimeZone = () => "America/Merida";
export const androidNavigation = { launch: () => Promise.resolve() };
