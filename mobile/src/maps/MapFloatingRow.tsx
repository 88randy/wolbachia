import { useState } from "react";
import { View } from "react-native";
import { useStyles } from "../theme/ThemeProvider.tsx";
import { MapFilterButton } from "./MapFilterButton.tsx";
import { MapFilterSheet } from "./MapFilterSheet.tsx";
import { MapListToggle } from "./MapListToggle.tsx";
import { SyncChip } from "../ui/SyncChip.tsx";
import { MapProgressPill } from "./MapProgressPill.tsx";
import { createMapChromeStyles } from "./map-chrome-styles.ts";
import type { MapChrome } from "./map-chrome-types.ts";
import type { MapPoint } from "./map-types.ts";
import type { TaskMapModel } from "./use-task-map.ts";

interface Props {
  readonly chrome: MapChrome;
  readonly model: TaskMapModel;
  readonly allPoints: readonly MapPoint[];
  readonly onViewList?: () => void;
}

/** The control row wraps at large text instead of letting the pills overlap. */
export function MapFloatingRow({ chrome, model, allPoints, onViewList }: Props) {
  const styles = useStyles(createMapChromeStyles);
  const [isFilterOpen, setFilterOpen] = useState(false);
  return (
    <View style={styles.row} pointerEvents="box-none">
      <MapProgressPill completed={chrome.completed} total={chrome.total} />
      <View style={[styles.round, styles.label]}>
        <SyncChip />
      </View>
      <MapFilterButton
        filter={model.filter}
        count={model.points.length}
        onPress={() => {
          setFilterOpen(true);
        }}
      />
      <View style={styles.spacer} pointerEvents="none" />
      {onViewList ? <MapListToggle onPress={onViewList} /> : null}
      <MapFilterSheet
        isOpen={isFilterOpen}
        points={allPoints}
        filter={model.filter}
        onFilter={model.onFilter}
        onClose={() => {
          setFilterOpen(false);
        }}
      />
    </View>
  );
}
