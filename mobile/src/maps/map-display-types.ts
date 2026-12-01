import type { LngLatPair, MapPoint, MapZone } from "./map-types.ts";

export interface MapDisplayProps {
  readonly points: readonly MapPoint[];
  readonly zones: readonly MapZone[];
  readonly lines: readonly (readonly LngLatPair[])[];
  readonly selectedId: string | null;
  readonly onSelectPoint: (id: string) => void;
  readonly onDeselect?: () => void;
  readonly fitToPoints?: boolean;
  readonly emptyMessage?: string;
  readonly bottomPadding?: number;
  readonly onViewList?: () => void;
  readonly locate?: { readonly onLocate: () => void; readonly center: LngLatPair | null };
}
