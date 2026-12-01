import { View } from "react-native";
import { useStyles } from "../theme/ThemeProvider.tsx";
import { MapStatusFilters } from "./MapStatusFilters.tsx";
import { MapTaskCanvas } from "./MapTaskCanvas.tsx";
import type { MapChrome } from "./map-chrome-types.ts";
import type { MapStatusFilter } from "./map-status-filter.ts";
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
  /** Full-screen layout (P10): floating controls replace the filter row. Omitted keeps the classic one. */
  readonly chrome?: MapChrome;
  /** Status filter shown first (default: all). */
  readonly initialFilter?: MapStatusFilter;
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
      {props.chrome ? null : (
        <MapStatusFilters points={points} filter={model.filter} onFilter={model.onFilter} />
      )}
      <MapTaskCanvas
        model={model}
        display={viewport}
        onStart={props.onStart}
        showDirections={showDirections}
        isLoading={props.isLoading}
        chrome={props.chrome}
        allPoints={points}
      />
    </View>
  );
}

/** The full-screen map opens a picked point's details at half height. */
function selectSnapFor(chrome: MapChrome | undefined) {
  return chrome ? "half" : undefined;
}

function useMapContent({
  points = NO_POINTS,
  zones = NO_ZONES,
  lines = NO_LINES,
  selectedId = null,
  onSelectPoint = NO_SELECT,
  showDirections = true,
  chrome,
  initialFilter,
  ...display
}: Props) {
  const { onDeselect } = display;
  const selectSnap = selectSnapFor(chrome);
  const model = useTaskMap({
    points,
    selectedId,
    onSelectPoint,
    onDeselect,
    selectSnap,
    initialFilter,
  });
  const viewport = viewportOf({ ...display, points, zones, lines }, model);
  return { points, model, viewport, showDirections };
}

function viewportOf(
  display: Omit<MapDisplayProps, "selectedId" | "onSelectPoint">,
  model: ReturnType<typeof useTaskMap>,
): MapDisplayProps {
  return {
    ...display,
    points: model.points,
    selectedId: model.point?.id ?? null,
    focus: model.focus,
    onSelectPoint: model.select,
    onDeselect: model.close,
    emptyMessage: display.points.length === 0 ? display.emptyMessage : undefined,
  };
}
