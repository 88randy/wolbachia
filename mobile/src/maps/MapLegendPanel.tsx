import { View } from "react-native";
import { useT } from "../i18n/I18nProvider.tsx";
import { useStyles } from "../theme/ThemeProvider.tsx";
import { AppText } from "../ui/AppText.tsx";
import { Button } from "../ui/Button.tsx";
import { MapLegendItems } from "./MapLegendItems.tsx";
import { MapNextPoint } from "./MapNextPoint.tsx";
import { createMapCardStyles } from "./map-card-styles.ts";
import type { MapPoint } from "./map-types.ts";
import type { MapSheetSnap } from "./map-sheet-state.ts";

interface Props {
  readonly points: readonly MapPoint[];
  readonly snap: MapSheetSnap;
  readonly onSelect: (id: string) => void;
  readonly onLegend: () => void;
  readonly emptyMessage?: string;
}

export function MapLegendPanel(props: Props) {
  const t = useT();
  const styles = useStyles(createMapCardStyles);
  return (
    <View style={styles.details}>
      {props.points.length === 0 ? (
        <AppText accessibilityLiveRegion="polite">
          {props.emptyMessage ?? t("mobile.map.noFilterResults")}
        </AppText>
      ) : null}
      <MapNextPoint points={props.points} selectedId={null} onSelect={props.onSelect} />
      {props.snap === "peek" ? (
        <Button
          variant="text"
          icon="list"
          label={t("mobile.map.legend")}
          onPress={props.onLegend}
        />
      ) : (
        <MapLegendItems />
      )}
    </View>
  );
}
