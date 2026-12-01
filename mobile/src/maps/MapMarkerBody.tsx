import { View } from "react-native";
import { useStyles, useTheme } from "../theme/ThemeProvider.tsx";
import { Icon } from "../ui/Icon.tsx";
import { MapMarkerLabels } from "./MapMarkerLabels.tsx";
import { createMapPointStyles } from "./map-point-styles.ts";
import type { MapPoint } from "./map-types.ts";

const STATUS_ICON_SIZE = 20;
const ACTION_ICON_SIZE = 12;

interface Props {
  readonly point: MapPoint;
  readonly hasLabel: boolean;
  readonly isSelected: boolean;
}

export function MapMarkerBody({ point, hasLabel, isSelected }: Props) {
  const styles = useStyles(createMapPointStyles);
  const { theme } = useTheme();
  const color = theme.color.status[point.tone].fg;
  const surface = [
    styles.marker,
    styles[point.tone],
    point.isNext && styles.next,
    (isSelected || point.isNext) && styles.selected,
    isSelected && styles.selectedSize,
  ];
  return (
    <View style={styles.body}>
      <View style={surface}>
        <View style={styles.glyphs}>
          <Icon name={point.icon} color={color} size={STATUS_ICON_SIZE} />
          {point.actionIcon ? (
            <Icon name={point.actionIcon} color={color} size={ACTION_ICON_SIZE} />
          ) : null}
        </View>
      </View>
      {hasLabel ? <MapMarkerLabels point={point} /> : null}
    </View>
  );
}
