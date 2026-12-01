import { Pressable } from "react-native";
import { useLocale, useT } from "../i18n/I18nProvider.tsx";
import { useStyles, useTheme } from "../theme/ThemeProvider.tsx";
import { AppText } from "../ui/AppText.tsx";
import { Icon } from "../ui/Icon.tsx";
import { PILL_HIT_SLOP, createMapChromeStyles } from "./map-chrome-styles.ts";
import type { MapStatusFilter } from "./map-status-filter.ts";
import { MAP_STATUSES } from "./task-map-presentation.ts";

interface Props {
  readonly filter: MapStatusFilter;
  /** Points the active filter shows. */
  readonly count: number;
  readonly onPress: () => void;
}

/** One button names the active filter; the status choices live in the sheet it opens. */
export function MapFilterButton({ filter, count, onPress }: Props) {
  const t = useT();
  const locale = useLocale();
  const styles = useStyles(createMapChromeStyles);
  const { theme } = useTheme();
  const status = filter === "all" ? t("mobile.map.allStatuses") : t(MAP_STATUSES[filter].key);
  const formatted = count.toLocaleString(locale);
  return (
    <Pressable
      style={[styles.pill, styles.filterPill]}
      accessibilityRole="button"
      accessibilityLabel={t("mobile.map.filterButton", { status, count: formatted })}
      hitSlop={PILL_HIT_SLOP}
      onPress={onPress}
    >
      <Icon name="filter" size={16} color={theme.color.actionStrong} />
      <AppText variant="captionStrong" style={styles.label}>
        {status}
      </AppText>
      <AppText variant="captionStrong" isMonospace>
        {formatted}
      </AppText>
    </Pressable>
  );
}
