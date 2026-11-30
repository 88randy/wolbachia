import { radius, spacing } from "@wolbachia/tokens";
import type { Theme } from "@wolbachia/tokens";
import { StyleSheet } from "react-native";

const TOUCH_TARGET = {
  minHeight: spacing[6],
  minWidth: spacing[6],
  alignItems: "center",
  justifyContent: "center",
} as const;

/** Every marker uses the same AA status foreground/background as the shared badge. */
export function createMapPointStyles(theme: Theme) {
  return StyleSheet.create({
    target: TOUCH_TARGET,
    marker: {
      minHeight: spacing[6],
      minWidth: spacing[6],
      padding: spacing[0.5],
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 1,
      borderColor: theme.color.border.strong,
      borderRadius: radius.md,
    },
    selected: { borderWidth: 3, borderColor: theme.color.action },
    compact: { minHeight: spacing[3], minWidth: spacing[4], padding: 0 },
    glyphs: { flexDirection: "row", gap: spacing[0.5], alignItems: "center" },
    success: { backgroundColor: theme.color.status.success.bg },
    warning: { backgroundColor: theme.color.status.warning.bg },
    critical: { backgroundColor: theme.color.status.critical.bg },
    info: { backgroundColor: theme.color.status.info.bg },
    neutral: { backgroundColor: theme.color.status.neutral.bg },
    successText: { color: theme.color.status.success.fg },
    warningText: { color: theme.color.status.warning.fg },
    criticalText: { color: theme.color.status.critical.fg },
    infoText: { color: theme.color.status.info.fg },
    neutralText: { color: theme.color.status.neutral.fg },
  });
}
