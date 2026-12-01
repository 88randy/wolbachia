import { View } from "react-native";
import { useT } from "../i18n/I18nProvider.tsx";
import { useStyles } from "../theme/ThemeProvider.tsx";
import { Button } from "../ui/Button.tsx";
import { MapDirectionsButton } from "./MapDirectionsButton.tsx";
import { createMapCardStyles } from "./map-card-styles.ts";
import type { MapPoint } from "./map-types.ts";

interface Props {
  readonly point: MapPoint;
  readonly showDirections: boolean;
  readonly onStart?: (id: string) => void;
}

export function MapPointActions({ point, showDirections, onStart }: Props) {
  const t = useT(),
    styles = useStyles(createMapCardStyles);
  return (
    <View style={[styles.quickActions, styles.card]}>
      {showDirections ? (
        <View style={styles.quickAction}>
          <MapDirectionsButton point={point} />
        </View>
      ) : null}
      {onStart && point.isStartable !== false ? (
        <View style={styles.quickAction}>
          <Button
            label={t("field.day.start")}
            onPress={() => {
              onStart(point.id);
            }}
          />
        </View>
      ) : null}
    </View>
  );
}
