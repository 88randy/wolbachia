import { View } from "react-native";
import { useLocale, useT } from "../i18n/I18nProvider.tsx";
import { useStyles } from "../theme/ThemeProvider.tsx";
import { AppText } from "../ui/AppText.tsx";
import { formatMapDistance } from "./map-distance.ts";
import { createMapCardStyles } from "./map-card-styles.ts";
import type { MapPoint } from "./map-types.ts";

export function MapPointMeta({ point }: { readonly point: MapPoint }) {
  const t = useT(),
    locale = useLocale(),
    styles = useStyles(createMapCardStyles);
  const distance = point.distanceM == null ? null : formatMapDistance(point.distanceM, locale);
  const labels = [
    point.blockLabel,
    point.actionLabel,
    distance ? t(distance.key, distance.params) : null,
  ].filter(Boolean);
  return (
    <View style={styles.row}>
      <AppText variant="caption" isMonospace>
        {labels.join(" · ")}
      </AppText>
    </View>
  );
}
