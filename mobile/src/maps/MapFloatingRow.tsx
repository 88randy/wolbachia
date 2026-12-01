import { View } from "react-native";
import { useStyles } from "../theme/ThemeProvider.tsx";
import { MapFilterControl } from "./MapFilterControl.tsx";
import { MapListToggle } from "./MapListToggle.tsx";
import { SyncChip } from "../ui/SyncChip.tsx";
import { MapProgressPill } from "./MapProgressPill.tsx";
import { createMapChromeStyles, createMapPillButtonStyles } from "./map-chrome-styles.ts";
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
  const pill = useStyles(createMapPillButtonStyles);
  return (
    <View style={styles.row} pointerEvents="box-none">
      <MapProgressPill completed={chrome.completed} total={chrome.total} />
      <MapFilterControl model={model} allPoints={allPoints} />
      <View style={styles.spacer} pointerEvents="none" />
      <View style={pill.backing}>
        <SyncChip isCompact />
      </View>
      {onViewList ? <MapListToggle onPress={onViewList} /> : null}
    </View>
  );
}
