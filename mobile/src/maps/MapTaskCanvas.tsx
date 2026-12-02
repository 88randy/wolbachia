import { useState } from "react";
import { View } from "react-native";
import type { LayoutChangeEvent } from "react-native";
import { useStyles } from "../theme/ThemeProvider.tsx";
import { MapFloatingTop } from "./MapFloatingTop.tsx";
import { MapTaskPanel } from "./MapTaskPanel.tsx";
import { MapViewport } from "./MapViewport.tsx";
import { createMapStyles } from "./map-styles.ts";
import type { MapDisplayProps } from "./map-display-types.ts";
import type { MapChrome } from "./map-chrome-types.ts";
import type { MapPoint } from "./map-types.ts";
import { useCompactSheet } from "./use-compact-sheet.ts";
import type { TaskMapModel } from "./use-task-map.ts";

interface Props {
  readonly model: TaskMapModel;
  readonly display: MapDisplayProps;
  readonly onStart?: (id: string) => void;
  readonly showDirections: boolean;
  readonly isLoading?: boolean;
  /** Full-screen layout: floating top controls over the map and a one-row peek sheet. */
  readonly chrome?: MapChrome;
  readonly allPoints: readonly MapPoint[];
}

export function MapTaskCanvas({ model, display, chrome, allPoints, ...panel }: Props) {
  const { styles, height, bottomPadding, setPadding, onLayout } = useMapCanvasLayout();
  const compact = useCompactSheet(chrome !== undefined);
  return (
    <View style={styles.canvas} onLayout={onLayout}>
      <MapViewport {...display} bottomPadding={bottomPadding} topReserve={compact?.topReserve} />
      {chrome ? (
        <MapFloatingTop
          chrome={chrome}
          model={model}
          allPoints={allPoints}
          onViewList={display.onViewList}
        />
      ) : null}
      <MapTaskPanel
        {...panel}
        model={model}
        height={height}
        onVisibleHeightChange={setPadding}
        locate={display.locate}
        emptyMessage={display.emptyMessage}
        compact={compact}
      />
    </View>
  );
}

function useMapCanvasLayout() {
  const styles = useStyles(createMapStyles);
  const [height, setHeight] = useState(0),
    [bottomPadding, setPadding] = useState(0);
  const onLayout = (event: LayoutChangeEvent) => {
    setHeight(event.nativeEvent.layout.height);
  };
  return { styles, height, bottomPadding, setPadding, onLayout };
}
