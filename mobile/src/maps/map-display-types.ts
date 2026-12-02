import type { LngLatPair, MapPoint, MapZone } from "./map-types.ts";

/** A request to move the camera to a point; a new `nonce` repeats the move to the same point. */
export interface MapFocus {
  readonly id: string;
  readonly nonce: number;
}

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
  readonly focus?: MapFocus | null;
  /** Height the floating top controls cover, so a focused point is centered below them. */
  readonly topReserve?: number;
  readonly onViewList?: () => void;
  readonly locate?: { readonly onLocate: () => void; readonly center: LngLatPair | null };
}
