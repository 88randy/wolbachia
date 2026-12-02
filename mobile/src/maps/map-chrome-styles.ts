import { mobileLayout, radius, shadow, spacing } from "@wolbachia/tokens";
import type { Theme } from "@wolbachia/tokens";
import { StyleSheet } from "react-native";

const pillShadow = [
  {
    offsetX: shadow.overlay.offsetX,
    offsetY: spacing[0.5],
    blurRadius: spacing[1],
    color: shadow.overlay.color,
  },
];

/** Visual height of the floating pills; the 44 dp touch target comes from `PILL_HIT_SLOP`. */
export const PILL_HEIGHT = spacing[4];
export const PILL_HIT_SLOP = {
  top: mobileLayout.compactGap,
  bottom: mobileLayout.compactGap,
  left: mobileLayout.compactGap,
  right: mobileLayout.compactGap,
} as const;

/** Both rows of floating controls: status-bar gap, a pill row, a gap, a pill row, a gap. */
export const TOP_CONTROLS_HEIGHT = spacing[1] + PILL_HEIGHT * 2 + spacing[1] * 2;

const row = {
  flexDirection: "row",
  alignItems: "center",
  gap: spacing[1],
  paddingHorizontal: spacing[2],
} as const;

/** Floating controls of the full-screen map: pills over the canvas, never a layout row. */
export const createMapChromeStyles = (theme: Theme) =>
  StyleSheet.create({
    overlay: { position: "absolute", top: 0, left: 0, right: 0, gap: spacing[1] },
    row: { ...row, flexWrap: "wrap" },
    pill: {
      minHeight: PILL_HEIGHT,
      flexDirection: "row",
      alignItems: "center",
      gap: spacing[0.5],
      paddingHorizontal: spacing[1.5],
      borderRadius: radius.full,
      borderWidth: 1,
      borderColor: theme.color.border.strong,
      backgroundColor: theme.color.surface,
      boxShadow: pillShadow,
    },
    filterPill: { flexShrink: 1 },
    secondRow: { ...row, alignItems: "flex-start" },
    noticeSlot: { flex: 1 },
    label: { flexShrink: 1 },
    spacer: { flexGrow: 1 },
  });

/** The notice pill. */
export const createMapNoticeStyles = (theme: Theme) =>
  StyleSheet.create({
    row: { alignItems: "flex-start" },
    pill: {
      minHeight: PILL_HEIGHT,
      flexDirection: "row",
      alignItems: "center",
      gap: spacing[0.5],
      paddingLeft: spacing[1.5],
      paddingRight: spacing[0.5],
      borderRadius: radius.full,
      borderWidth: 1,
      borderColor: theme.color.border.strong,
      boxShadow: pillShadow,
    },
    info: { backgroundColor: theme.color.status.info.bg },
    warning: { backgroundColor: theme.color.status.warning.bg },
  });

/** Buttons inside the floating pills: small to look at, 44 dp to touch through `PILL_HIT_SLOP`. */
export const createMapPillButtonStyles = (theme: Theme) =>
  StyleSheet.create({
    round: {
      width: PILL_HEIGHT,
      height: PILL_HEIGHT,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: radius.full,
      borderWidth: 1,
      borderColor: theme.color.border.strong,
      backgroundColor: theme.color.surface,
      boxShadow: pillShadow,
    },
    backing: {
      flexShrink: 1,
      borderRadius: radius.full,
      backgroundColor: theme.color.surface,
      boxShadow: pillShadow,
    },
  });

/** Content of a pill button: a row of glyph and text, and the small dismiss target. */
export const createMapPillContentStyles = () =>
  StyleSheet.create({
    button: {
      ...row,
      flexShrink: 1,
      minHeight: PILL_HEIGHT,
      paddingHorizontal: 0,
      gap: spacing[0.5],
    },
    dismiss: {
      width: PILL_HEIGHT,
      height: PILL_HEIGHT,
      alignItems: "center",
      justifyContent: "center",
    },
    text: { flexShrink: 1 },
  });

/** The notice pill expanded into a card. */
export const createMapNoticeCardStyles = (theme: Theme) =>
  StyleSheet.create({
    card: {
      alignSelf: "stretch",
      gap: spacing[1],
      padding: spacing[1],
      borderRadius: radius.xl,
      borderWidth: 1,
      borderColor: theme.color.border.soft,
      backgroundColor: theme.color.surface,
      boxShadow: pillShadow,
    },
    body: { maxHeight: spacing[6] * 5 },
  });

/** Fills the sheet's modal, behind the sheet itself. */
const fill = { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 } as const;

/** The filter sheet. */
export const createMapFilterSheetStyles = (theme: Theme) =>
  StyleSheet.create({
    root: { flex: 1, justifyContent: "flex-end" },
    scrim: { ...fill, backgroundColor: theme.color.navy, opacity: 0.55 },
    sheet: {
      gap: spacing[2],
      padding: spacing[2],
      borderTopLeftRadius: radius.xl,
      borderTopRightRadius: radius.xl,
      backgroundColor: theme.color.surface,
    },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing[1] },
  });

/** The one-row peek of the bottom sheet. */
export const createMapPeekStyles = () =>
  StyleSheet.create({
    row,
    text: {
      flex: 1,
      minHeight: spacing[6],
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      columnGap: spacing[1],
    },
    action: { flexShrink: 0 },
  });
