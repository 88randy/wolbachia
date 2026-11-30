import { View } from "react-native";
import { useT } from "../i18n/I18nProvider.tsx";
import { useStyles, useTheme } from "../theme/ThemeProvider.tsx";
import { AppText } from "../ui/AppText.tsx";
import { Badge } from "../ui/Badge.tsx";
import { Icon } from "../ui/Icon.tsx";
import { createMapCardStyles } from "./map-card-styles.ts";
import { MAP_ACTIONS, MAP_STATUSES } from "./task-map-presentation.ts";

/** P10 and P33b explain the exact same vocabulary as their markers. */
export function MapLegendItems() {
  const t = useT();
  const { theme } = useTheme();
  const styles = useStyles(createMapCardStyles);
  return (
    <>
      <AppText variant="captionStrong">{t("mobile.map.statuses")}</AppText>
      {Object.entries(MAP_STATUSES).map(([status, state]) => (
        <Badge key={status} tone={state.tone} icon={state.icon} label={t(state.key)} />
      ))}
      <AppText variant="captionStrong">{t("mobile.map.actions")}</AppText>
      {Object.entries(MAP_ACTIONS).map(([action, state]) => (
        <View key={action} style={styles.row}>
          <Icon name={state.icon} color={theme.color.text.primary} />
          <AppText variant="caption">{t(state.key)}</AppText>
        </View>
      ))}
    </>
  );
}
