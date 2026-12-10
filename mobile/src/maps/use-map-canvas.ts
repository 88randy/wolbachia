import type { MapProps } from "@maplibre/maplibre-react-native";
import { useMemo, useState } from "react";
import { useT } from "../i18n/I18nProvider.tsx";
import { useStyles } from "../theme/ThemeProvider.tsx";
import { dayInitialViewFor, initialViewFor } from "./map-geo.ts";
import { cachedTilesBounds } from "./map-tiles-cache.ts";
import { cachedMapView } from "./map-view-cache.ts";
import { createMapStyles } from "./map-styles.ts";
import type { MapDisplayProps } from "./map-display-types.ts";
import { OVERVIEW_ZOOM } from "./map-zoom.ts";

/** Camera policy is separate from the native map's rendering and events. */
export function useMapCanvas(props: MapDisplayProps) {
  const styles = useStyles(createMapStyles);
  const t = useT();
  const { points, zones, lines, fitToPoints = false } = props;
  // Empty map: the center's map view (#462), else the offline extract's own bounds (#461).
  const [extent] = useState(cachedTilesBounds);
  const [configured] = useState(cachedMapView);
  const view = useMemo(
    () =>
      fitToPoints
        ? dayInitialViewFor(points, zones, { fallback: extent, view: configured })
        : initialViewFor(points, zones, { lines, fallback: extent, view: configured }),
    [points, zones, lines, fitToPoints, extent, configured],
  );
  const [zoom, setZoom] = useState(OVERVIEW_ZOOM);
  const map: Omit<MapProps, "mapStyle"> = {
    style: styles.map,
    // Map contentInset updates Android's viewport; padding-only camera stops do not.
    contentInset: { bottom: props.bottomPadding ?? 0 },
    accessibilityLabel: t("mobile.map.label"),
    attribution: false,
    logo: false,
    onPress: props.onDeselect,
    onRegionDidChange: (event) => {
      setZoom(event.nativeEvent.zoom);
    },
  };
  return { map, view, zoom };
}
