import { mobileLayout, radius, spacing } from "@wolbachia/tokens";
import type { Theme } from "@wolbachia/tokens";
import { Pressable, StyleSheet } from "react-native";

import { useT } from "../i18n/I18nProvider.tsx";
import { useNavigation } from "../navigation/NavigationProvider.tsx";
import { deriveChipState } from "../sync/chip-state.ts";
import { useSyncSnapshot } from "../sync/use-sync.ts";
import { useStyles, useTheme } from "../theme/ThemeProvider.tsx";
import { AppText } from "./AppText.tsx";
import { presentChip } from "./chip-presentation.ts";
import { Icon } from "./Icon.tsx";

/** Design: the chip is 48 dp high (`.chip`), a comfortable target next to the 44 dp minimum. */
const MIN_HEIGHT = 48;
const ICON_SIZE = 20;
const SLOP = mobileLayout.compactGap;
const COMPACT_HIT_SLOP = { top: SLOP, bottom: SLOP, left: SLOP, right: SLOP } as const;

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    large: { minHeight: 56, minWidth: 56 },
    compact: { minHeight: 32, paddingHorizontal: spacing[1] },
    chip: {
      minHeight: MIN_HEIGHT,
      flexDirection: "row",
      alignItems: "center",
      gap: mobileLayout.compactGap,
      paddingHorizontal: spacing[1.5],
      borderRadius: radius.full,
      flexShrink: 1,
      maxWidth: "100%",
    },
    success: { backgroundColor: theme.color.status.success.bg },
    warning: { backgroundColor: theme.color.status.warning.bg },
    critical: { backgroundColor: theme.color.status.critical.bg },
    label: { flexShrink: 1 },
  });

/**
 * The sync indicator of the top bar: all sent, N to upload, no signal, or error. It opens the
 * inbox (P28); on the inbox itself it only reports. Its words double as the TalkBack label.
 */
export function SyncChip({
  largeTarget = false,
  isCompact = false,
}: {
  readonly largeTarget?: boolean;
  /** Floating over a map: smaller to look at, the same 44 dp to touch (hit slop). */
  readonly isCompact?: boolean;
}) {
  const styles = useStyles(createStyles);
  const { push } = useNavigation();
  const { tone, icon, label, color, hint } = useChipPresentation();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      disabled={hint === undefined}
      onPress={() => {
        push({ name: "inbox" });
      }}
      hitSlop={isCompact ? COMPACT_HIT_SLOP : undefined}
      style={[styles.chip, styles[tone], largeTarget && styles.large, isCompact && styles.compact]}
    >
      <Icon name={icon} color={color} size={ICON_SIZE} />
      <AppText variant="status" style={[styles.label, { color }]}>
        {label}
      </AppText>
    </Pressable>
  );
}

function useChipPresentation() {
  const { theme } = useTheme();
  const t = useT();
  const { route } = useNavigation();
  const { tone, icon, messageKey, params } = presentChip(deriveChipState(useSyncSnapshot()));
  return {
    tone,
    icon,
    color: theme.color.status[tone].fg,
    label: t(messageKey, params),
    // On the inbox itself the chip only reports: no hint, not pressable.
    hint: route.name === "inbox" ? undefined : t("mobile.chip.hint"),
  };
}
