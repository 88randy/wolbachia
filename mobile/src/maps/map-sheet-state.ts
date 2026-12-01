import { spacing } from "@wolbachia/tokens";

export type MapSheetSnap = "peek" | "half" | "full";

export interface MapSheetState {
  readonly snap: MapSheetSnap;
  readonly selectedId: string | null;
}

export type MapSheetEvent =
  | { readonly type: "select"; readonly id: string }
  | { readonly type: "close" | "legend" }
  | { readonly type: "snap"; readonly snap: MapSheetSnap };

export const INITIAL_MAP_SHEET: MapSheetState = { snap: "peek", selectedId: null };
export const MAP_SHEET_SNAPS: readonly MapSheetSnap[] = ["peek", "half", "full"];

/** Selection replaces the legend; dismissing never hides the persistent sheet. */
export function transitionMapSheet(state: MapSheetState, event: MapSheetEvent): MapSheetState {
  switch (event.type) {
    case "select":
      return { snap: "peek", selectedId: event.id };
    case "close":
      return INITIAL_MAP_SHEET;
    case "legend":
      return {
        selectedId: null,
        snap: state.selectedId !== null || state.snap === "peek" ? "half" : "peek",
      };
    case "snap":
      return { ...state, snap: event.snap };
  }
}

/** Leave one control row of map visible even at the full detent. */
export function mapSheetHeights(availableHeight: number, textScale = 1) {
  const full = Math.max(0, availableHeight - spacing[6] - spacing[2]);
  const peek = Math.min(full * 0.85, (spacing[6] * 5 + spacing[2]) * textScale);
  return { peek, half: (peek + full) / 2, full };
}

export function nearestSheetSnap(
  visibleHeight: number,
  heights: Record<MapSheetSnap, number>,
): MapSheetSnap {
  return MAP_SHEET_SNAPS.reduce(
    (nearest, snap) =>
      Math.abs(heights[snap] - visibleHeight) < Math.abs(heights[nearest] - visibleHeight)
        ? snap
        : nearest,
    "peek",
  );
}

export function adjacentSheetSnap(
  snap: MapSheetSnap,
  direction: "expand" | "collapse",
): MapSheetSnap {
  const offset = direction === "expand" ? 1 : -1;
  return (
    MAP_SHEET_SNAPS[
      Math.max(0, Math.min(MAP_SHEET_SNAPS.length - 1, MAP_SHEET_SNAPS.indexOf(snap) + offset))
    ] ?? "peek"
  );
}
