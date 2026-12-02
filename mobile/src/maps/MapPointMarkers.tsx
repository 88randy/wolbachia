import { MapPointMarker } from "./MapPointMarker.tsx";
import type { MapPoint } from "./map-types.ts";

/**
 * Street zoom only: selected annotations render last. Quadrant points sit metres apart, so only
 * the selected point (or, with none, the next one) carries its text label; the rest keep glyphs.
 */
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
  const labelledId = selectedId ?? points.find((point) => point.isNext)?.id;
  return ordered.map((point) => (
    <MapPointMarker
      key={point.id}
      point={point}
      isSelected={point.id === selectedId}
      hasLabel={point.id === labelledId}
      onSelect={onSelect}
    />
  ));
}
