import { radius, spacing } from "@wolbachia/tokens";
import type { Theme } from "@wolbachia/tokens";
import { StyleSheet } from "react-native";

const layout = StyleSheet.create({
  panel: { maxHeight: "45%", flexShrink: 1 },
  card: { padding: spacing[2], gap: spacing[1] },
  details: { gap: spacing[1] },
  heading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing[1],
  },
  title: { flex: 1 },
  nextPoint: {
    minHeight: spacing[6],
    padding: spacing[1.5],
    marginHorizontal: spacing[2],
    gap: spacing[0.5],
    borderRadius: radius.md,
    borderWidth: 1,
  },
  quickActions: { flexDirection: "row", flexWrap: "wrap", gap: spacing[1] },
  quickAction: { flex: 1, minWidth: spacing[6] * 2 },
  controlsColumn: { alignItems: "flex-end", gap: spacing[1] },
  floatingControls: { flexDirection: "row", alignItems: "center", gap: spacing[1] },
  floatingButton: {
    borderRadius: radius.full,
    borderWidth: 1,
  },
  action: { flexDirection: "row", alignItems: "center", gap: spacing[1], flexWrap: "wrap" },
  row: { flexDirection: "row", alignItems: "center", gap: spacing[1], flexWrap: "wrap" },
  controls: { paddingHorizontal: spacing[2] },
  legend: { flexShrink: 1, maxHeight: "35%" },
  legendItems: { gap: spacing[1], padding: spacing[2], paddingTop: 0 },
  toggle: { minHeight: spacing[6], paddingVertical: spacing[1], justifyContent: "center" },
});

export const createMapCardStyles = (theme: Theme) =>
  StyleSheet.create({
    ...layout,
    panel: { ...layout.panel, backgroundColor: theme.color.surface },
    nextPoint: {
      ...layout.nextPoint,
      borderColor: theme.color.border.strong,
      backgroundColor: theme.color.tint,
    },
    floatingButton: {
      ...layout.floatingButton,
      backgroundColor: theme.color.surface,
      borderColor: theme.color.border.strong,
    },
    controls: { ...layout.controls, backgroundColor: theme.color.surface },
    legend: { ...layout.legend, backgroundColor: theme.color.surface },
  });
