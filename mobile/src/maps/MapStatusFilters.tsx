import { View } from "react-native";
import { useStyles } from "../theme/ThemeProvider.tsx";
import { AppScrollView } from "../ui/AppScrollView.tsx";
import { MapStatusChip } from "./MapStatusChip.tsx";
import { createMapFilterStyles } from "./map-filter-styles.ts";
import { mapFilterOptions } from "./map-filter-options.ts";
import type { MapStatusFilter } from "./map-status-filter.ts";
import type { MapPoint } from "./map-types.ts";

interface Props {
  readonly points: readonly MapPoint[];
  readonly filter: MapStatusFilter;
  readonly onFilter: (filter: MapStatusFilter) => void;
}

/** One horizontal row keeps counts readable without taking the map's height. */
export function MapStatusFilters({ points, filter, onFilter }: Props) {
  const styles = useStyles(createMapFilterStyles);
  return (
    <View style={styles.bar}>
      <AppScrollView horizontal contentContainerStyle={styles.chips}>
        {mapFilterOptions(points, filter).map(({ status, count }) => (
          <MapStatusChip
            key={status}
            status={status}
            count={count}
            isSelected={filter === status}
            onPress={() => {
              onFilter(status);
            }}
          />
        ))}
      </AppScrollView>
    </View>
  );
}
