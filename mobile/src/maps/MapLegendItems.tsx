import { View } from "react-native";
import { useT } from "../i18n/I18nProvider.tsx";
import { useStyles, useTheme } from "../theme/ThemeProvider.tsx";
import { AppText } from "../ui/AppText.tsx";
import { Icon } from "../ui/Icon.tsx";
import { createMapLegendGridStyles } from "./map-legend-styles.ts";
import { MAP_ACTIONS, MAP_STATUSES } from "./task-map-presentation.ts";

/**
 * P10 and P33b explain the exact same vocabulary as their markers: one compact row per status
 * (tinted glyph + text, never color alone; long labels need the full width) and the short action
 * names in two columns.
 */
export function MapLegendItems() {
  const t = useT();
  const { theme } = useTheme();
  const styles = useStyles(createMapLegendGridStyles);
  return (
    <>
      <AppText variant="captionStrong">{t("mobile.map.statuses")}</AppText>
      <MapLegendStatuses />
      <AppText variant="captionStrong">{t("mobile.map.actions")}</AppText>
      <View style={styles.grid}>
        {Object.entries(MAP_ACTIONS).map(([action, state]) => (
          <View key={action} style={styles.cell}>
            <View style={styles.swatch}>
              <Icon name={state.icon} color={theme.color.text.primary} size={16} />
            </View>
            <AppText variant="caption" style={styles.label}>
              {t(state.key)}
            </AppText>
          </View>
        ))}
      </View>
    </>
  );
}

function MapLegendStatuses() {
  const t = useT();
  const { theme } = useTheme();
  const styles = useStyles(createMapLegendGridStyles);
  return (
    <View style={styles.list}>
      {Object.entries(MAP_STATUSES).map(([status, state]) => (
        <View key={status} style={styles.row}>
          <View style={[styles.swatch, styles[state.tone]]}>
            <Icon name={state.icon} color={theme.color.status[state.tone].fg} size={14} />
          </View>
          <AppText variant="caption" style={styles.label}>
            {t(state.key)}
          </AppText>
        </View>
      ))}
    </View>
  );
}
