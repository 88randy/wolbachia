import { View } from "react-native";
import { useT } from "../i18n/I18nProvider.tsx";
import { useStyles } from "../theme/ThemeProvider.tsx";
import { AppScrollView } from "../ui/AppScrollView.tsx";
import { Button } from "../ui/Button.tsx";
import { MapDirectionsButton } from "./MapDirectionsButton.tsx";
import { MapPointDetails } from "./MapPointDetails.tsx";
import { MapPointHeading } from "./MapPointHeading.tsx";
import { createMapCardStyles } from "./map-card-styles.ts";
import type { MapPoint } from "./map-types.ts";

/** The selected point stays below the map; large text can scroll within the card. */
export function MapFooter({
  point,
  showDirections,
  onStart,
  onClose,
}: {
  readonly point: MapPoint | null;
  readonly showDirections: boolean;
  readonly onStart?: (id: string) => void;
  readonly onClose?: () => void;
}) {
  const styles = useStyles(createMapCardStyles);
  const t = useT();
  if (point === null) return null;
  return (
    <AppScrollView style={styles.panel} contentContainerStyle={styles.card}>
      <MapPointHeading point={point} onClose={onClose} />
      <MapPointDetails point={point} />
      <View style={styles.card}>
        {showDirections ? <MapDirectionsButton point={point} /> : null}
        {onStart && point.isStartable !== false ? (
          <Button
            label={t("field.day.start")}
            onPress={() => {
              onStart(point.id);
            }}
          />
        ) : null}
      </View>
    </AppScrollView>
  );
}
