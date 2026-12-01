import { radius, spacing } from "@wolbachia/tokens";
import type { Theme } from "@wolbachia/tokens";
import { StyleSheet } from "react-native";

export const createMapFilterStyles = (theme: Theme) =>
  StyleSheet.create({
    bar: { backgroundColor: theme.color.surface },
    chips: { gap: spacing[1], paddingHorizontal: spacing[2], paddingVertical: spacing[1] },
    chip: {
      minHeight: spacing[6],
      flexDirection: "row",
      alignItems: "center",
      gap: spacing[1],
      paddingHorizontal: spacing[1.5],
      borderRadius: radius.full,
      borderWidth: 1,
      borderColor: theme.color.border.soft,
      backgroundColor: theme.color.surface,
    },
    selected: {
      borderWidth: 2,
      borderColor: theme.color.actionStrong,
      backgroundColor: theme.color.tint,
    },
  });
