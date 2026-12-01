import { View } from "react-native";
import { useT } from "../i18n/I18nProvider.tsx";
import { useStyles } from "../theme/ThemeProvider.tsx";
import { Button } from "../ui/Button.tsx";
import { MapLegendEmpty } from "./MapLegendEmpty.tsx";
import { MapLegendItems } from "./MapLegendItems.tsx";
import { MapLegendLoading } from "./MapLegendLoading.tsx";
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
  readonly isLoading?: boolean;
  readonly onClearFilter?: () => void;
}

export function MapLegendPanel(props: Props) {
  const t = useT();
  const styles = useStyles(createMapCardStyles);
  if (props.isLoading) return <MapLegendLoading />;
  return (
    <View style={styles.details}>
      {props.points.length === 0 ? (
        <MapLegendEmpty emptyMessage={props.emptyMessage} onClearFilter={props.onClearFilter} />
      ) : null}
      <MapNextPoint points={props.points} selectedId={null} onSelect={props.onSelect} />
      {props.snap === "peek" ? (
        <Button
          variant="text"
          icon="layers"
          label={t("mobile.map.legend")}
          onPress={props.onLegend}
        />
      ) : (
        <MapLegendItems />
      )}
    </View>
  );
}
