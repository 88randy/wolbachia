import { spacing } from "@wolbachia/tokens";
import { Pressable, View } from "react-native";
import { useT } from "../i18n/I18nProvider.tsx";
import { useStyles, useTheme } from "../theme/ThemeProvider.tsx";
import { AppText } from "../ui/AppText.tsx";
import { Icon } from "../ui/Icon.tsx";
import { createMapHeaderStyles } from "./map-header-styles.ts";

/** Shared P10/P33b segmented navigation with a selected map tab. */
export function MapViewToggle({ onViewList }: { readonly onViewList: () => void }) {
  const { t, styles, theme, listProps, mapProps } = useViewToggle(onViewList);
  return (
    <View style={styles.segments} accessibilityRole="tablist">
      <Pressable style={styles.segment} {...listProps}>
        <Icon name="list" size={spacing[2.5]} color={theme.color.text.primary} />
        <AppText style={styles.toggleLabel} variant="captionStrong">
          {t("mobile.map.list")}
        </AppText>
      </Pressable>
      <View style={[styles.segment, styles.active]} {...mapProps}>
        <Icon name="map" size={spacing[2.5]} color={theme.color.actionStrong} />
        <AppText style={styles.toggleLabel} variant="captionStrong">
          {t("courier.tabs.map")}
        </AppText>
      </View>
    </View>
  );
}

function useViewToggle(onViewList: () => void) {
  const t = useT();
  const styles = useStyles(createMapHeaderStyles);
  const { theme } = useTheme();
  return {
    t,
    styles,
    theme,
    listProps: {
      accessibilityRole: "tab" as const,
      accessibilityLabel: t("mobile.map.list"),
      accessibilityState: { selected: false },
      onPress: onViewList,
    },
    mapProps: {
      accessible: true,
      accessibilityRole: "tab" as const,
      accessibilityLabel: t("courier.tabs.map"),
      accessibilityState: { selected: true },
    },
  };
}
