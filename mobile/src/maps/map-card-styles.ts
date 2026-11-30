import { spacing } from "@wolbachia/tokens";
import type { Theme } from "@wolbachia/tokens";
import { StyleSheet } from "react-native";

export const createMapCardStyles = (theme: Theme) =>
  StyleSheet.create({
    panel: { maxHeight: "45%", flexShrink: 1, backgroundColor: theme.color.surface },
    card: { padding: spacing[2], gap: spacing[1] },
    details: { gap: spacing[1] },
    heading: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: spacing[1],
    },
    title: { flex: 1 },
    action: { flexDirection: "row", alignItems: "center", gap: spacing[1], flexWrap: "wrap" },
    row: { flexDirection: "row", alignItems: "center", gap: spacing[1], flexWrap: "wrap" },
    controls: { paddingHorizontal: spacing[2], backgroundColor: theme.color.surface },
    legend: { flexShrink: 1, maxHeight: "35%", backgroundColor: theme.color.surface },
    legendItems: { gap: spacing[1], padding: spacing[2], paddingTop: 0 },
    toggle: { minHeight: spacing[6], paddingVertical: spacing[1], justifyContent: "center" },
  });
