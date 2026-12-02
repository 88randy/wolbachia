import { View } from "react-native";
import { useStyles } from "../theme/ThemeProvider.tsx";
import { MapStatusChip } from "./MapStatusChip.tsx";
import { createMapFilterSheetStyles } from "./map-chrome-styles.ts";
import { mapFilterOptions } from "./map-filter-options.ts";
import type { MapStatusFilter } from "./map-status-filter.ts";
import type { MapPoint } from "./map-types.ts";

interface Props {
  readonly points: readonly MapPoint[];
  readonly filter: MapStatusFilter;
  readonly onFilter: (filter: MapStatusFilter) => void;
  readonly onClose: () => void;
}

/** One chip per status with its count; the choice is applied and the sheet closes. */
export function MapFilterChoices({ points, filter, onFilter, onClose }: Props) {
  const styles = useStyles(createMapFilterSheetStyles);
  return (
    <View style={styles.chips}>
      {mapFilterOptions(points, filter).map((option) => (
        <MapStatusChip
          key={option.status}
          status={option.status}
          count={option.count}
          isSelected={filter === option.status}
          onPress={() => {
            onFilter(option.status);
            onClose();
          }}
        />
      ))}
    </View>
  );
}
