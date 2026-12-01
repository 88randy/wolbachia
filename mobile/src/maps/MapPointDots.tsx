import { GeoJSONSource } from "@maplibre/maplibre-react-native";
import { useMemo } from "react";
import { useTheme } from "../theme/ThemeProvider.tsx";
import type { MapPoint } from "./map-types.ts";
import { mapPointFeatures } from "./map-point-features.ts";
import { MapDotLayer } from "./MapDotLayer.tsx";

const SOURCE = "route-points";

/** Overview of the route points: small dots without labels, drawn under every label. */
export function MapPointDots({
  points,
  onSelect,
  selectedId = null,
}: {
  readonly points: readonly MapPoint[];
  readonly onSelect?: (id: string) => void;
  readonly selectedId?: string | null;
}) {
  const { theme } = useTheme();
  const data = useMemo(
    () => mapPointFeatures(points, theme, selectedId),
    [points, theme, selectedId],
  );
  return (
    <GeoJSONSource
      id={SOURCE}
      data={data}
      onPress={(event) => {
        event.stopPropagation();
        const id: unknown = event.nativeEvent.features[0]?.properties?.id;
        if (typeof id === "string") onSelect?.(id);
      }}
    >
      <MapDotLayer source={SOURCE} />
    </GeoJSONSource>
  );
}
