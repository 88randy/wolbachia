import { MapPointMarker } from "./MapPointMarker.tsx";
import type { MapPoint } from "./map-types.ts";

/** Street zoom only: selected annotations render last, with readable code and status. */
export function MapPointMarkers({
  points,
  selectedId,
  onSelect,
}: {
  readonly points: readonly MapPoint[];
  readonly selectedId: string | null;
  readonly onSelect: (id: string) => void;
}) {
  const ordered = [
    ...points.filter((point) => point.id !== selectedId && !point.isNext),
    ...points.filter((point) => point.id !== selectedId && point.isNext),
    ...points.filter((point) => point.id === selectedId),
  ];
  return ordered.map((point) => (
    <MapPointMarker
      key={point.id}
      point={point}
      isSelected={point.id === selectedId}
      onSelect={onSelect}
    />
  ));
}
