import { View } from "react-native";
import { useStyles } from "../theme/ThemeProvider.tsx";
import { AppScrollView } from "../ui/AppScrollView.tsx";
import { MapStatusChip } from "./MapStatusChip.tsx";
import { createMapFilterStyles } from "./map-filter-styles.ts";
import { mapStatusCounts } from "./map-status-filter.ts";
import type { MapStatusFilter } from "./map-status-filter.ts";
import type { MapPoint } from "./map-types.ts";
import { MAP_STATUSES } from "./task-map-presentation.ts";
import type { MapTaskStatus } from "./task-map-presentation.ts";

interface Props {
  readonly points: readonly MapPoint[];
  readonly filter: MapStatusFilter;
  readonly onFilter: (filter: MapStatusFilter) => void;
}

/** One horizontal row keeps counts readable without taking the map's height. */
export function MapStatusFilters({ points, filter, onFilter }: Props) {
  const styles = useStyles(createMapFilterStyles);
  const counts = mapStatusCounts(points);
  const statuses = (Object.keys(MAP_STATUSES) as MapTaskStatus[]).filter(
    (status) => counts[status] > 0 || filter === status,
  );
  return (
    <View style={styles.bar}>
      <AppScrollView horizontal contentContainerStyle={styles.chips}>
        {(["all", ...statuses] as const).map((status) => (
          <MapStatusChip
            key={status}
            status={status}
            count={status === "all" ? points.length : counts[status]}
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
