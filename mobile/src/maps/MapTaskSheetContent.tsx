import { MapFooter } from "./MapFooter.tsx";
import { MapLegendPanel } from "./MapLegendPanel.tsx";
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
}

/** The persistent panel alternates the same space between legend and entity details. */
export function MapTaskSheetContent(props: Props) {
  if (props.point)
    return (
      <MapFooter
        point={props.point}
        showDirections={false}
        actions={null}
        onClose={props.onClose}
        detailLevel={props.snap === "peek" ? "compact" : "expanded"}
      />
    );
  return <MapLegendPanel {...props} />;
}
