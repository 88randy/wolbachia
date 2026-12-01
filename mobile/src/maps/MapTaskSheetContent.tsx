import { MapFooter } from "./MapFooter.tsx";
import { MapLegendPanel } from "./MapLegendPanel.tsx";
import { MapPointDetails } from "./MapPointDetails.tsx";
import type { MapPoint } from "./map-types.ts";
import type { MapSheetSnap } from "./map-sheet-state.ts";

interface Props {
  readonly points: readonly MapPoint[];
  readonly point: MapPoint | null;
  readonly snap: MapSheetSnap;
  readonly onSelect: (id: string) => void;
  readonly onClose: () => void;
  readonly onLegend: () => void;
  readonly emptyMessage?: string;
  readonly isLoading?: boolean;
  readonly onClearFilter?: () => void;
}

/** The persistent panel alternates the same space between legend and entity details. */
export function MapTaskSheetContent(props: Props) {
  if (props.point)
    return (
      <MapFooter point={props.point} onClose={props.onClose}>
        {props.snap === "peek" ? null : <MapPointDetails point={props.point} />}
      </MapFooter>
    );
  return <MapLegendPanel {...props} />;
}
