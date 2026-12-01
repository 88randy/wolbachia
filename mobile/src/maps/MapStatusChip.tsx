import { Pressable } from "react-native";
import { useLocale, useT } from "../i18n/I18nProvider.tsx";
import { useStyles, useTheme } from "../theme/ThemeProvider.tsx";
import { AppText } from "../ui/AppText.tsx";
import { Badge } from "../ui/Badge.tsx";
import { Icon } from "../ui/Icon.tsx";
import { createMapFilterStyles } from "./map-filter-styles.ts";
import type { MapStatusFilter } from "./map-status-filter.ts";
import { MAP_STATUSES } from "./task-map-presentation.ts";

interface Props {
  readonly status: MapStatusFilter;
  readonly count: number;
  readonly isSelected: boolean;
  readonly onPress: () => void;
}

/** Count and status glyph stay inside the same accessible filter target. */
export function MapStatusChip({ status, count, isSelected, onPress }: Props) {
  const styles = useStyles(createMapFilterStyles);
  const { theme } = useTheme();
  const t = useT();
  const locale = useLocale();
  const state = status === "all" ? null : MAP_STATUSES[status];
  const label = state ? t(state.key) : t("mobile.map.allStatuses");
  const formattedCount = count.toLocaleString(locale);
  return (
    <Pressable
      style={[styles.chip, isSelected ? styles.selected : null]}
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${formattedCount}`}
      accessibilityState={{ selected: isSelected }}
      onPress={onPress}
    >
      {isSelected ? <Icon name="check" color={theme.color.actionStrong} /> : null}
      {state ? (
        <Badge tone={state.tone} icon={state.icon} label={label} />
      ) : (
        <AppText variant="captionStrong">{label}</AppText>
      )}
      <AppText variant="captionStrong" isMonospace>
        {formattedCount}
      </AppText>
    </Pressable>
  );
}
