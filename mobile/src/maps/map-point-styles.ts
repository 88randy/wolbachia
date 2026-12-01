import { radius, spacing } from "@wolbachia/tokens";
import type { Theme } from "@wolbachia/tokens";
import { StyleSheet } from "react-native";

const COMMON_STYLES = StyleSheet.create({
  target: {
    minHeight: spacing[6],
    minWidth: spacing[6],
    alignItems: "center",
    justifyContent: "center",
  },
  body: { alignItems: "center", gap: spacing[1], padding: spacing[1] },
  marker: {
    width: spacing[5],
    height: spacing[5],
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderRadius: radius.full,
    borderBottomRightRadius: spacing[0.5],
    transform: [{ rotate: "45deg" }],
  },
  selectedSize: { width: spacing[6], height: spacing[6], borderWidth: 3 },
  next: { borderWidth: 2 },
  glyphs: {
    flexDirection: "row",
    gap: spacing[0.5],
    alignItems: "center",
    transform: [{ rotate: "-45deg" }],
  },
  label: { borderRadius: radius.sm, paddingHorizontal: spacing[1], paddingVertical: spacing[0.5] },
});

function statusColors(colors: Theme["color"]["status"]["info"]) {
  return { backgroundColor: colors.bg, borderColor: colors.fg };
}

/** Opaque pin fills and halos retain glyph contrast over any underlying map feature. */
export function createMapPointStyles(theme: Theme) {
  return StyleSheet.create({
    ...COMMON_STYLES,
    label: { ...COMMON_STYLES.label, backgroundColor: theme.color.surface },
    selected: { borderColor: theme.color.action },
    success: statusColors(theme.color.status.success),
    warning: statusColors(theme.color.status.warning),
    critical: statusColors(theme.color.status.critical),
    info: statusColors(theme.color.status.info),
    neutral: statusColors(theme.color.status.neutral),
    successText: { color: theme.color.status.success.fg },
    warningText: { color: theme.color.status.warning.fg },
    criticalText: { color: theme.color.status.critical.fg },
    infoText: { color: theme.color.status.info.fg },
    neutralText: { color: theme.color.status.neutral.fg },
  });
}
