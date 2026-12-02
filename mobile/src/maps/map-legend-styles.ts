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

/** Aligned two-column grids of the legend items. */
export const createMapLegendGridStyles = () =>
  StyleSheet.create({
    content: { gap: spacing[1.5], paddingHorizontal: spacing[2], paddingBottom: spacing[2] },
    grid: { flexDirection: "row", flexWrap: "wrap", columnGap: spacing[1], rowGap: spacing[1] },
    cell: {
      flexBasis: "47%",
      flexGrow: 1,
      flexDirection: "row",
      alignItems: "center",
      gap: spacing[1],
    },
    label: { flexShrink: 1 },
  });
