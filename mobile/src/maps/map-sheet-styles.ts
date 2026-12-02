import { radius, shadow, spacing } from "@wolbachia/tokens";
import type { Theme } from "@wolbachia/tokens";
import { StyleSheet } from "react-native";

/** The round controls row riding on the sheet: a 48 dp button and its gap. */
export const SHEET_CONTROLS_HEIGHT = 48 + spacing[1];

const container = { position: "absolute", bottom: 0, left: 0, right: 0 } as const;
const controls = {
  alignItems: "flex-end",
  paddingRight: spacing[2],
  paddingBottom: spacing[1],
} as const;
const handle = {
  minHeight: spacing[6],
  flex: 1,
  alignItems: "center",
  justifyContent: "center",
  gap: spacing[0.5],
} as const;
const collapse = {
  minWidth: spacing[6],
  minHeight: spacing[6],
  alignItems: "center",
  justifyContent: "center",
} as const;
const sheetShadow = [
  {
    offsetX: shadow.overlay.offsetX,
    offsetY: -shadow.overlay.offsetY,
    blurRadius: shadow.overlay.blur,
    color: shadow.overlay.color,
  },
];

export const createMapSheetStyles = (theme: Theme) =>
  StyleSheet.create({
    container,
    controls,
    handle,
    collapse,
    surface: {
      backgroundColor: theme.color.surface,
      borderTopLeftRadius: radius.xl,
      borderTopRightRadius: radius.xl,
      borderWidth: 1,
      borderColor: theme.color.border.soft,
      boxShadow: sheetShadow,
    },
    handleRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: spacing[1] },
    grip: {
      width: spacing[4],
      height: spacing[0.5],
      borderRadius: radius.full,
      backgroundColor: theme.color.border.strong,
    },
    content: { paddingBottom: spacing[2] },
  });

export function mapSheetFrameStyle(height: number) {
  return StyleSheet.create({ frame: { height } }).frame;
}

export function mapSheetContentStyle(height: number) {
  return StyleSheet.create({
    content: { height: Math.max(0, height - spacing[6]), flexGrow: 0, flexShrink: 0 },
  }).content;
}
