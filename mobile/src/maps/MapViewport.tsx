import { useMemo } from "react";
import { View } from "react-native";
import { useStyles, useTheme } from "../theme/ThemeProvider.tsx";
import { AppText } from "../ui/AppText.tsx";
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
      {props.emptyMessage ? (
        <View style={styles.footer}>
          <AppText variant="caption" accessibilityLiveRegion="polite">
            {props.emptyMessage}
          </AppText>
        </View>
      ) : null}
      {mapStyle === null ? (
        <MapUnavailable isLoading={state.kind === "loading"} onRetry={retry} />
      ) : (
        <MapSurface {...props} mapStyle={mapStyle} />
      )}
    </View>
  );
}
