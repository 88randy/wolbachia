import { radius, spacing } from "@wolbachia/tokens";
import type { Theme } from "@wolbachia/tokens";
import { StyleSheet } from "react-native";

const layout = StyleSheet.create({
  header: {
    paddingHorizontal: spacing[2],
    paddingTop: spacing[1],
    gap: spacing[1],
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
  },
  progress: { flexShrink: 1 },
  viewToggle: { flexGrow: 1, flexBasis: spacing[6] * 4 },
  toggleLabel: { flexShrink: 1 },
  segments: {
    flexDirection: "row",
    padding: spacing[0.5],
    borderRadius: radius.md,
  },
  segment: {
    flex: 1,
    minHeight: spacing[6],
    padding: spacing[1],
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing[1],
  },
  active: {
    borderRadius: radius.sm,
    borderWidth: 1,
  },
});

export const createMapHeaderStyles = (theme: Theme) =>
  StyleSheet.create({
    ...layout,
    header: { ...layout.header, backgroundColor: theme.color.surface },
    segments: { ...layout.segments, backgroundColor: theme.color.background },
    active: {
      ...layout.active,
      backgroundColor: theme.color.surface,
      borderColor: theme.color.actionStrong,
    },
  });
