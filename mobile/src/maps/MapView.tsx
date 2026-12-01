import { View } from "react-native";
import { useStyles } from "../theme/ThemeProvider.tsx";
import { MapStatusFilters } from "./MapStatusFilters.tsx";
import { MapTaskCanvas } from "./MapTaskCanvas.tsx";
import type { MapDisplayProps } from "./map-display-types.ts";
import { createMapStyles } from "./map-styles.ts";
import type { LngLatPair, MapPoint, MapZone } from "./map-types.ts";
import { useTaskMap } from "./use-task-map.ts";
interface Props {
  readonly points?: readonly MapPoint[];
  readonly zones?: readonly MapZone[];
  readonly lines?: readonly (readonly LngLatPair[])[];
  readonly selectedId?: string | null;
  readonly onSelectPoint?: (id: string) => void;
  readonly onStart?: (id: string) => void;
  readonly showDirections?: boolean;
  readonly onDeselect?: () => void;
  readonly fitToPoints?: boolean;
  readonly emptyMessage?: string;
  readonly locate?: MapDisplayProps["locate"];
  readonly onViewList?: () => void;
  readonly isLoading?: boolean;
}
const NO_POINTS: readonly MapPoint[] = [];
const NO_ZONES: readonly MapZone[] = [];
const NO_LINES: readonly (readonly LngLatPair[])[] = [];
const NO_SELECT = (): void => undefined;

/** Shared P10/P33b field map: a nonmodal sheet and display-only filters. */
export function MapView(props: Props) {
  const styles = useStyles(createMapStyles);
  const { points, model, viewport, showDirections } = useMapContent(props);
  return (
    <View style={styles.root}>
      <MapStatusFilters points={points} filter={model.filter} onFilter={model.onFilter} />
      <MapTaskCanvas
        model={model}
        display={viewport}
        onStart={props.onStart}
        showDirections={showDirections}
        isLoading={props.isLoading}
      />
    </View>
  );
}

function useMapContent({
  points = NO_POINTS,
  zones = NO_ZONES,
  lines = NO_LINES,
  selectedId = null,
  onSelectPoint = NO_SELECT,
  showDirections = true,
  ...display
}: Props) {
  const model = useTaskMap({ points, selectedId, onSelectPoint, onDeselect: display.onDeselect });
  const viewport = {
    ...display,
    points: model.points,
    zones,
    lines,
    selectedId: model.point?.id ?? null,
    onSelectPoint: model.select,
    onDeselect: model.close,
    emptyMessage: points.length === 0 ? display.emptyMessage : undefined,
  };
  return { points, model, viewport, showDirections };
}
