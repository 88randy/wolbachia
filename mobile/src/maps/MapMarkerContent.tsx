import { Pressable } from "react-native";
import { useStyles } from "../theme/ThemeProvider.tsx";
import { MapMarkerBody } from "./MapMarkerBody.tsx";
import { createMapPointStyles } from "./map-point-styles.ts";
import type { MapPoint } from "./map-types.ts";

interface Props {
  readonly point: MapPoint;
  readonly isSelected: boolean;
  readonly hasLabel: boolean;
  readonly onSelect: (id: string) => void;
}

/** Status and action have separate glyphs; the full meaning is also the accessible name. */
export function MapMarkerContent({ point, isSelected, hasLabel, onSelect }: Props) {
  const styles = useStyles(createMapPointStyles);
  return (
    <Pressable
      style={styles.target}
      accessibilityRole="button"
      accessibilityState={{ selected: isSelected }}
      accessibilityLabel={[point.label, point.actionLabel, point.statusLabel]
        .filter(Boolean)
        .join(", ")}
      onPress={() => {
        onSelect(point.id);
      }}
    >
      <MapMarkerBody point={point} hasLabel={hasLabel} isSelected={isSelected} />
    </Pressable>
  );
}
