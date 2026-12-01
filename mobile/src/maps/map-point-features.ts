import type { Theme } from "@wolbachia/tokens";
import type { MapPoint } from "./map-types.ts";

/** Native dot selection keeps task identity, including two actions at the same coordinates. */
export function mapPointFeatures(
  points: readonly MapPoint[],
  theme: Theme,
  selectedId: string | null = null,
): GeoJSON.FeatureCollection<GeoJSON.Point> {
  return {
    type: "FeatureCollection",
    features: points.map((point) => ({
      type: "Feature",
      properties: {
        id: point.id,
        color: theme.color.status[point.tone].fg,
        status: point.status ?? "unknown",
        isSelected: point.id === selectedId,
        isNext: point.isNext === true,
      },
      geometry: { type: "Point", coordinates: [point.lng, point.lat] },
    })),
  };
}
