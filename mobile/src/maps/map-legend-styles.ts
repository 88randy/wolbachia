import { radius, shadow, spacing } from "@wolbachia/tokens";
import type { Theme } from "@wolbachia/tokens";
import { StyleSheet } from "react-native";

const cardShadow = [
  {
    offsetX: shadow.overlay.offsetX,
    offsetY: spacing[0.5],
    blurRadius: spacing[1],
    color: shadow.overlay.color,
  },
];

/** The legend is its own floating card: help information, apart from the to-do sheet. */
export const createMapLegendStyles = (theme: Theme) =>
  StyleSheet.create({
    card: {
      width: spacing[6] * 6,
      maxWidth: "100%",
      borderRadius: radius.xl,
      borderWidth: 1,
      borderColor: theme.color.border.soft,
      backgroundColor: theme.color.surface,
      boxShadow: cardShadow,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingLeft: spacing[2],
      paddingRight: spacing[0.5],
    },
    title: { flexShrink: 1 },
    close: {
      width: spacing[6],
      height: spacing[6],
      alignItems: "center",
      justifyContent: "center",
    },
    body: { maxHeight: spacing[6] * 6 },
  });

/** Compact legend rows: a 24 dp glyph swatch and a 13 sp label, evenly spaced. */
export const createMapLegendGridStyles = (theme: Theme) =>
  StyleSheet.create({
    content: { gap: spacing[1], paddingHorizontal: spacing[2], paddingBottom: spacing[2] },
    list: { gap: spacing[0.5] },
    grid: { flexDirection: "row", flexWrap: "wrap", rowGap: spacing[0.5] },
    row: { flexDirection: "row", alignItems: "center", gap: spacing[1] },
    cell: { width: "50%", flexDirection: "row", alignItems: "center", gap: spacing[1] },
    swatch: {
      width: spacing[3],
      height: spacing[3],
      borderRadius: radius.full,
      alignItems: "center",
      justifyContent: "center",
    },
    success: { backgroundColor: theme.color.status.success.bg },
    warning: { backgroundColor: theme.color.status.warning.bg },
    critical: { backgroundColor: theme.color.status.critical.bg },
    info: { backgroundColor: theme.color.status.info.bg },
    neutral: { backgroundColor: theme.color.status.neutral.bg },
    label: { flexShrink: 1, color: theme.color.text.primary },
  });
