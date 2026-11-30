import { MapPointMarker } from "./MapPointMarker.tsx";
import type { MapPoint } from "./map-types.ts";
import { POINT_LABEL_ZOOM } from "./map-zoom.ts";

/** Overview uses small glyphs; close or selected points add their code and status text. */
export function MapPointMarkers({
  points,
  zoom,
  selectedId,
  onSelect,
}: {
  readonly points: readonly MapPoint[];
  readonly zoom: number;
  readonly selectedId: string | null;
  readonly onSelect: (id: string) => void;
}) {
  const ordered = [
    ...points.filter((point) => point.id !== selectedId),
    ...points.filter((point) => point.id === selectedId),
  ];
  return ordered.map((point) => (
    <MapPointMarker
      key={point.id}
      point={point}
      isSelected={point.id === selectedId}
      hasLabel={zoom >= POINT_LABEL_ZOOM || point.id === selectedId}
      onSelect={onSelect}
    />
  ));
}
