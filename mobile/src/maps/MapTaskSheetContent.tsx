import { MapFooter } from "./MapFooter.tsx";
import { MapLegendPanel } from "./MapLegendPanel.tsx";
import { MapPeekContent } from "./MapPeekContent.tsx";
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
  /** Full-screen map: the peek is one row instead of the legend/next-point card. */
  readonly isCompact?: boolean;
  readonly onStart?: (id: string) => void;
}

/** The persistent panel alternates the same space between legend and entity details. */
export function MapTaskSheetContent(props: Props) {
  if (props.isCompact && props.snap === "peek") return <MapPeekContent {...props} />;
  if (props.point)
    return (
      <MapFooter point={props.point} onClose={props.onClose}>
        {props.snap === "peek" ? null : <MapPointDetails point={props.point} />}
      </MapFooter>
    );
  return <MapLegendPanel {...props} />;
}
