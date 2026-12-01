import { useState } from "react";
import { View } from "react-native";
import type { LayoutChangeEvent } from "react-native";
import { useStyles } from "../theme/ThemeProvider.tsx";
import { MapTaskPanel } from "./MapTaskPanel.tsx";
import { MapViewport } from "./MapViewport.tsx";
import { createMapStyles } from "./map-styles.ts";
import type { MapDisplayProps } from "./map-display-types.ts";
import type { TaskMapModel } from "./use-task-map.ts";

interface Props {
  readonly model: TaskMapModel;
  readonly display: MapDisplayProps;
  readonly onStart?: (id: string) => void;
  readonly showDirections: boolean;
  readonly isLoading?: boolean;
}

export function MapTaskCanvas({ model, display, onStart, showDirections, isLoading }: Props) {
  const { styles, height, bottomPadding, setPadding, onLayout } = useMapCanvasLayout();
  return (
    <View style={styles.canvas} onLayout={onLayout}>
      <MapViewport {...display} bottomPadding={bottomPadding} />
      <MapTaskPanel
        model={model}
        height={height}
        onVisibleHeightChange={setPadding}
        onStart={onStart}
        showDirections={showDirections}
        locate={display.locate}
        emptyMessage={display.emptyMessage}
        isLoading={isLoading}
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
