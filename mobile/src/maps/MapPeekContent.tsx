import { MapLegendEmpty } from "./MapLegendEmpty.tsx";
import { MapLegendLoading } from "./MapLegendLoading.tsx";
import { MapPeekRow } from "./MapPeekRow.tsx";
import type { MapPoint } from "./map-types.ts";

interface Props {
  readonly points: readonly MapPoint[];
  readonly point: MapPoint | null;
  readonly onSelect: (id: string) => void;
  readonly onStart?: (id: string) => void;
  readonly emptyMessage?: string;
  readonly isLoading?: boolean;
  readonly onClearFilter?: () => void;
}

/** Loading, empty (day or filter) or the next/selected point: always one compact row. */
export function MapPeekContent({ points, point, onSelect, onStart, ...state }: Props) {
  if (state.isLoading) return <MapLegendLoading />;
  const shown = point ?? points.find((candidate) => candidate.isNext) ?? points[0];
  if (shown === undefined)
    return <MapLegendEmpty emptyMessage={state.emptyMessage} onClearFilter={state.onClearFilter} />;
  return (
    <MapPeekRow point={shown} isSelected={point !== null} onOpen={onSelect} onStart={onStart} />
  );
}
