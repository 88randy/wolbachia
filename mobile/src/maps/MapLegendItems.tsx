import { View } from "react-native";
import { useT } from "../i18n/I18nProvider.tsx";
import { useStyles, useTheme } from "../theme/ThemeProvider.tsx";
import { AppText } from "../ui/AppText.tsx";
import { Badge } from "../ui/Badge.tsx";
import { Icon } from "../ui/Icon.tsx";
import { createMapLegendGridStyles } from "./map-legend-styles.ts";
import { MAP_ACTIONS, MAP_STATUSES } from "./task-map-presentation.ts";

/** P10 and P33b explain the exact same vocabulary as their markers, in aligned two-column grids. */
export function MapLegendItems() {
  const t = useT();
  const { theme } = useTheme();
  const styles = useStyles(createMapLegendGridStyles);
  return (
    <>
      <AppText variant="captionStrong">{t("mobile.map.statuses")}</AppText>
      <View style={styles.grid}>
        {Object.entries(MAP_STATUSES).map(([status, state]) => (
          <View key={status} style={styles.cell}>
            <Badge tone={state.tone} icon={state.icon} label={t(state.key)} />
          </View>
        ))}
      </View>
      <AppText variant="captionStrong">{t("mobile.map.actions")}</AppText>
      <View style={styles.grid}>
        {Object.entries(MAP_ACTIONS).map(([action, state]) => (
          <View key={action} style={styles.cell}>
            <Icon name={state.icon} color={theme.color.text.primary} />
            <AppText variant="caption" style={styles.label}>
              {t(state.key)}
            </AppText>
          </View>
        ))}
      </View>
    </>
  );
}
