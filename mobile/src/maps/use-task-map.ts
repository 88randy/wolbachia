import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { filterMapPoints } from "./map-status-filter.ts";
import type { MapStatusFilter } from "./map-status-filter.ts";
import type { MapFocus } from "./map-display-types.ts";
import type { MapPoint } from "./map-types.ts";
import { INITIAL_MAP_SHEET, transitionMapSheet } from "./map-sheet-state.ts";
import type { MapSheetEvent, MapSheetSnap, MapSheetState } from "./map-sheet-state.ts";
interface Options {
  readonly points: readonly MapPoint[];
  readonly selectedId: string | null;
  readonly onSelectPoint: (id: string) => void;
  readonly onDeselect?: () => void;
  /** Detent a selected point opens at; the full-screen map opens details at half. */
  readonly selectSnap?: MapSheetSnap;
  /** Filter applied on first render; P10 starts on pending work. */
  readonly initialFilter?: MapStatusFilter;
}

/** Only presentation is local; capture and live data remain with the caller. */
export function useTaskMap(options: Options) {
  const [filter, setFilter] = useState<MapStatusFilter>(options.initialFilter ?? "all");
  const [focus, setFocus] = useState<MapFocus | null>(null);
  const [isLegendOpen, setLegendOpen] = useState(false);
  const points = useMemo(() => filterMapPoints(options.points, filter), [options.points, filter]);
  const { sheet, dispatch } = useSheetSelection({ ...options, points });
  const point = points.find((candidate) => candidate.id === sheet.selectedId) ?? null;
  const actions = createTaskMapActions({
    ...options,
    points,
    selectedId: sheet.selectedId,
    dispatch,
    setFocus,
    setLegendOpen,
  });
  const onFilter = setFilter;
  return { points, point, filter, focus, isLegendOpen, sheet, dispatch, onFilter, ...actions };
}

/** Nothing selected: the next task of the day, as the legend's "next point" card offers. */
function nextPointOf(points: readonly MapPoint[], selectedId: string | null) {
  const index = points.findIndex((candidate) => candidate.id === selectedId);
  if (index === -1) return points.find((point) => point.isNext) ?? points[0];
  return points[(index + 1) % points.length];
}

interface ActionInput extends Options {
  readonly dispatch: (event: MapSheetEvent) => void;
  readonly setFocus: (update: (previous: MapFocus | null) => MapFocus) => void;
  readonly setLegendOpen: (update: boolean | ((isOpen: boolean) => boolean)) => void;
}

function createTaskMapActions(input: ActionInput) {
  const { points, selectedId, dispatch, setFocus, setLegendOpen } = input;
  const { onSelectPoint, onDeselect, selectSnap } = input;
  // The sheet answers at once; the caller's (slower, persisted) selection follows.
  const select = (id: string) => {
    setLegendOpen(false);
    dispatch({ type: "select", id, snap: selectSnap });
    onSelectPoint(id);
  };
  return {
    select,
    selectNext: () => {
      const next = nextPointOf(points, selectedId);
      if (!next) return;
      select(next.id);
      setFocus((previous) => ({ id: next.id, nonce: (previous?.nonce ?? 0) + 1 }));
    },
    // A map tap or the close of the sheet also ends the legend card.
    close: () => {
      setLegendOpen(false);
      dispatch({ type: "close" });
      onDeselect?.();
    },
    // The legend is its own card: it never touches the sheet or the selection.
    legend: () => {
      setLegendOpen((isOpen) => !isOpen);
    },
  };
}
export type TaskMapModel = ReturnType<typeof useTaskMap>;

type SheetSelection = Pick<Options, "selectedId" | "onDeselect" | "selectSnap"> & {
  readonly points: readonly MapPoint[];
};

/**
 * The sheet owns the selection the user sees. The caller's `selectedId` is followed only when it
 * CHANGES: re-syncing on every render (callbacks change identity each render) made a stale
 * selection that was still being cleared collapse the sheet the user had just opened.
 */
function useSheetSelection({ selectedId, points, onDeselect, selectSnap }: SheetSelection) {
  // Starts from the caller's selection, so a restored point is on screen from the first render.
  const [sheet, setSheet] = useState(() => sheetFor(selectedId, selectSnap));
  const latest = useRef({ onDeselect, selectSnap });
  latest.current = { onDeselect, selectSnap };
  const dispatch = useCallback((event: MapSheetEvent) => {
    setSheet((current) => transitionMapSheet(current, event));
  }, []);
  useFollowSelection(selectedId, setSheet, latest);
  const isHidden =
    sheet.selectedId !== null && !points.some((point) => point.id === sheet.selectedId);
  useEffect(() => {
    if (!isHidden) return;
    setSheet(INITIAL_MAP_SHEET);
    latest.current.onDeselect?.();
  }, [isHidden]);
  return { sheet, dispatch };
}

function sheetFor(selectedId: string | null, snap: MapSheetSnap | undefined): MapSheetState {
  return selectedId === null
    ? INITIAL_MAP_SHEET
    : transitionMapSheet(INITIAL_MAP_SHEET, { type: "select", id: selectedId, snap });
}

function useFollowSelection(
  selectedId: string | null,
  setSheet: (update: (current: MapSheetState) => MapSheetState) => void,
  latest: { readonly current: Pick<Options, "selectSnap"> },
) {
  useEffect(() => {
    setSheet((current) =>
      current.selectedId === selectedId ? current : sheetFor(selectedId, latest.current.selectSnap),
    );
  }, [selectedId, setSheet, latest]);
}
