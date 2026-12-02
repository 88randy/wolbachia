import { spacing } from "@wolbachia/tokens";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useStyles } from "../theme/ThemeProvider.tsx";
import { MapFloatingRow } from "./MapFloatingRow.tsx";
import { MapListToggle } from "./MapListToggle.tsx";
import { MapNoticePill } from "./MapNoticePill.tsx";
import { createMapChromeStyles } from "./map-chrome-styles.ts";
import type { MapChrome } from "./map-chrome-types.ts";
import type { MapPoint } from "./map-types.ts";
import type { TaskMapModel } from "./use-task-map.ts";

interface Props {
  readonly chrome: MapChrome;
  readonly model: TaskMapModel;
  /** Every point of the day: the filter sheet's counts do not shrink with the active filter. */
  readonly allPoints: readonly MapPoint[];
  readonly onViewList?: () => void;
}

/** Row 1: progress, filter, sync. Row 2: the list toggle, then the notices pill. */
export function MapFloatingTop({ chrome, model, allPoints, onViewList }: Props) {
  const styles = useStyles(createMapChromeStyles);
  const { top } = useSafeAreaInsets();
  return (
    <View style={[styles.overlay, { paddingTop: top + spacing[1] }]} pointerEvents="box-none">
      <MapFloatingRow chrome={chrome} model={model} allPoints={allPoints} />
      <View style={styles.secondRow} pointerEvents="box-none">
        {onViewList ? <MapListToggle onPress={onViewList} /> : null}
        <View style={styles.noticeSlot} pointerEvents="box-none">
          <MapNoticePill {...chrome.notices} collapse={model.focus?.nonce ?? 0} />
        </View>
      </View>
    </View>
  );
}
