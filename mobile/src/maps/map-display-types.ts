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
  /**
   * Height the sheet is settling to, plus its control row. The sheet reports its inset only after
   * it animates, so a "next point" move uses this to center between the top controls and the sheet.
   */
  readonly focusBottom?: number;
  readonly onViewList?: () => void;
  readonly locate?: { readonly onLocate: () => void; readonly center: LngLatPair | null };
}
