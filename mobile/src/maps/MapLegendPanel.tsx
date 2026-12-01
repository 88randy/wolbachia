import { View } from "react-native";
import { useStyles } from "../theme/ThemeProvider.tsx";
import { MapLegendEmpty } from "./MapLegendEmpty.tsx";
import { MapLegendLoading } from "./MapLegendLoading.tsx";
import { MapNextPoint } from "./MapNextPoint.tsx";
import { createMapCardStyles } from "./map-card-styles.ts";
import type { MapPoint } from "./map-types.ts";

interface Props {
  readonly points: readonly MapPoint[];
  readonly onSelect: (id: string) => void;
  readonly emptyMessage?: string;
  readonly isLoading?: boolean;
  readonly onClearFilter?: () => void;
}

export function MapLegendPanel(props: Props) {
  const styles = useStyles(createMapCardStyles);
  if (props.isLoading) return <MapLegendLoading />;
  return (
    <View style={styles.details}>
      {props.points.length === 0 ? (
        <MapLegendEmpty emptyMessage={props.emptyMessage} onClearFilter={props.onClearFilter} />
      ) : null}
      <MapNextPoint points={props.points} selectedId={null} onSelect={props.onSelect} />
    </View>
  );
}
