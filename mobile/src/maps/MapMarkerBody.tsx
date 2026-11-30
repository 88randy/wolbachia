import { View } from "react-native";
import { useStyles, useTheme } from "../theme/ThemeProvider.tsx";
import { Icon } from "../ui/Icon.tsx";
import { MapMarkerLabels } from "./MapMarkerLabels.tsx";
import { createMapPointStyles } from "./map-point-styles.ts";
import type { MapPoint } from "./map-types.ts";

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
    isSelected && styles.selected,
    !hasLabel && styles.compact,
  ];
  const size = hasLabel ? 16 : 12;
  return (
    <View style={surface}>
      <View style={styles.glyphs}>
        <Icon name={point.icon} color={color} size={size} />
        {point.actionIcon ? <Icon name={point.actionIcon} color={color} size={size} /> : null}
      </View>
      {hasLabel ? <MapMarkerLabels point={point} /> : null}
    </View>
  );
}
