import { useState } from "react";
import { Pressable, View } from "react-native";
import { useT } from "../i18n/I18nProvider.tsx";
import { useStyles } from "../theme/ThemeProvider.tsx";
import { AppScrollView } from "../ui/AppScrollView.tsx";
import { AppText } from "../ui/AppText.tsx";
import { MapLegendItems } from "./MapLegendItems.tsx";
import { createMapCardStyles } from "./map-card-styles.ts";

/** Collapsed by default so map progress is the main content. */
export function MapLegend() {
  const [isExpanded, setExpanded] = useState(false);
  const t = useT();
  const styles = useStyles(createMapCardStyles);
  return (
    <View style={styles.legend}>
      <Pressable
        style={[styles.controls, styles.toggle]}
        accessibilityRole="button"
        accessibilityLabel={t("mobile.map.legend")}
        accessibilityState={{ expanded: isExpanded }}
        onPress={() => {
          setExpanded(!isExpanded);
        }}
      >
        <AppText variant="captionStrong">{t("mobile.map.legend")}</AppText>
      </Pressable>
      {isExpanded ? (
        <AppScrollView contentContainerStyle={styles.legendItems}>
          <MapLegendItems />
        </AppScrollView>
      ) : null}
    </View>
  );
}
