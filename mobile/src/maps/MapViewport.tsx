import { useMemo } from "react";
import { View } from "react-native";
import { useStyles, useTheme } from "../theme/ThemeProvider.tsx";
import { MapSurface } from "./MapSurface.tsx";
import { MapUnavailable } from "./MapUnavailable.tsx";
import { buildMapStyle } from "./map-style.ts";
import { createMapStyles } from "./map-styles.ts";
import type { MapDisplayProps } from "./map-display-types.ts";
import { useMapTiles } from "./use-map-tiles.ts";

/** Missing tiles do not hide the empty-day message or keyboard/screen-reader point controls. */
export function MapViewport(props: MapDisplayProps) {
  const { theme } = useTheme();
  const styles = useStyles(createMapStyles);
  const { state, retry } = useMapTiles();
  const uri = state.kind === "ready" ? state.uri : null;
  const mapStyle = useMemo(() => (uri === null ? null : buildMapStyle(uri, theme)), [uri, theme]);
  return (
    <View style={styles.canvas}>
      {mapStyle === null ? (
        <View style={[styles.canvas, { paddingBottom: props.bottomPadding ?? 0 }]}>
          <MapUnavailable
            isLoading={state.kind === "loading"}
            onRetry={retry}
            onViewList={props.onViewList}
          />
        </View>
      ) : (
        <MapSurface {...props} mapStyle={mapStyle} />
      )}
    </View>
  );
}
