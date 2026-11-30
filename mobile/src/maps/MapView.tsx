import { View } from "react-native";
import { useStyles } from "../theme/ThemeProvider.tsx";
import { MapFooter } from "./MapFooter.tsx";
import { MapLegend } from "./MapLegend.tsx";
import { MapNextPoint } from "./MapNextPoint.tsx";
import { MapViewport } from "./MapViewport.tsx";
import type { MapDisplayProps } from "./map-display-types.ts";
import { createMapStyles } from "./map-styles.ts";
import type { LngLatPair, MapPoint, MapZone } from "./map-types.ts";

interface Props {
  readonly points?: readonly MapPoint[];
  readonly zones?: readonly MapZone[];
  /** The courier's own track, one line per shift, drawn under the points. */
  readonly lines?: readonly (readonly LngLatPair[])[];
  /** Highlighted point; the directions button targets it. */
  readonly selectedId?: string | null;
  readonly onSelectPoint?: (id: string) => void;
  /** "Empezar" in the selected point's card. */
  readonly onStart?: (id: string) => void;
  /** Shows the directions button under the map when a point is selected. Default true. */
  readonly showDirections?: boolean;
  readonly onDeselect?: () => void;
  readonly fitToPoints?: boolean;
  readonly emptyMessage?: string;
  readonly locate?: MapDisplayProps["locate"];
}

const NO_POINTS: readonly MapPoint[] = [];
const NO_ZONES: readonly MapZone[] = [];
const NO_LINES: readonly (readonly LngLatPair[])[] = [];
const NO_SELECT = (): void => undefined;

/**
 * Embeddable offline map: quadrants as polygons (color + dash pattern + label), points with
 * status icon + text, the user location and a big directions button. Tiles come from our own
 * extract, downloaded once and kept on the device. Place it inside a plain flex View.
 */
export function MapView({
  points = NO_POINTS,
  zones = NO_ZONES,
  lines = NO_LINES,
  selectedId = null,
  onSelectPoint = NO_SELECT,
  onStart,
  showDirections = true,
  ...display
}: Props) {
  const styles = useStyles(createMapStyles);
  const viewport = { ...display, points, zones, lines, selectedId, onSelectPoint };
  return (
    <View style={styles.root}>
      <MapViewport {...viewport} />
      {points.some((point) => point.status !== undefined) ? <MapLegend /> : null}
      <MapNextPoint
        points={points}
        selectedId={selectedId}
        onSelect={onSelectPoint === NO_SELECT ? undefined : onSelectPoint}
      />
      <MapFooter
        point={points.find((point) => point.id === selectedId) ?? null}
        showDirections={showDirections}
        onStart={onStart}
        onClose={display.onDeselect}
      />
    </View>
  );
}
