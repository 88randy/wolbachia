import { Pressable, View } from "react-native";
import { useT } from "../i18n/I18nProvider.tsx";
import { useStyles, useTheme } from "../theme/ThemeProvider.tsx";
import { AppScrollView } from "../ui/AppScrollView.tsx";
import { AppText } from "../ui/AppText.tsx";
import { Icon } from "../ui/Icon.tsx";
import { MapLegendItems } from "./MapLegendItems.tsx";
import { createMapLegendGridStyles, createMapLegendStyles } from "./map-legend-styles.ts";

/** Floating "Leyenda" card above its button; only its close button, or a map tap, ends it. */
export function MapLegendCard({ onClose }: { readonly onClose: () => void }) {
  const t = useT();
  const styles = useStyles(createMapLegendStyles);
  const grid = useStyles(createMapLegendGridStyles);
  const { theme } = useTheme();
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <AppText variant="bodyStrong" accessibilityRole="header" style={styles.title}>
          {t("mobile.map.legend")}
        </AppText>
        <Pressable
          style={styles.close}
          accessibilityRole="button"
          accessibilityLabel={t("mobile.map.legendClose")}
          onPress={onClose}
        >
          <Icon name="close" size={20} color={theme.color.text.primary} />
        </Pressable>
      </View>
      <AppScrollView style={styles.body} contentContainerStyle={grid.content}>
        <MapLegendItems />
      </AppScrollView>
    </View>
  );
}
