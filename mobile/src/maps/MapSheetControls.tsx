import { View } from "react-native";
import { useT } from "../i18n/I18nProvider.tsx";
import { useStyles } from "../theme/ThemeProvider.tsx";
import { MapControlButton } from "./MapControlButton.tsx";
import { MapLegendCard } from "./MapLegendCard.tsx";
import { MapLocateButton } from "./MapLocateButton.tsx";
import { createMapCardStyles } from "./map-card-styles.ts";

interface Props {
  readonly onLocate?: () => void;
  readonly onLegend: () => void;
  readonly onNext?: () => void;
  readonly isLegendOpen: boolean;
}

export function MapSheetControls({ onLocate, onLegend, onNext, isLegendOpen }: Props) {
  const styles = useStyles(createMapCardStyles);
  const t = useT();
  return (
    <View style={styles.controlsColumn}>
      {isLegendOpen ? <MapLegendCard onClose={onLegend} /> : null}
      <View style={styles.floatingControls}>
        {onNext ? (
          <MapControlButton icon="right" label={t("mobile.map.nextPoint")} onPress={onNext} />
        ) : null}
        {onLocate ? <MapLocateButton onLocate={onLocate} /> : null}
        <MapControlButton icon="layers" label={t("mobile.map.legend")} onPress={onLegend} />
      </View>
    </View>
  );
}
