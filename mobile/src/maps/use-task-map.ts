import { useCallback, useEffect, useMemo, useState } from "react";
import { filterMapPoints } from "./map-status-filter.ts";
import type { MapStatusFilter } from "./map-status-filter.ts";
import type { MapPoint } from "./map-types.ts";
import { INITIAL_MAP_SHEET, transitionMapSheet } from "./map-sheet-state.ts";
import type { MapSheetEvent, MapSheetSnap } from "./map-sheet-state.ts";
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
  const points = useMemo(() => filterMapPoints(options.points, filter), [options.points, filter]);
  const point = points.find((candidate) => candidate.id === options.selectedId) ?? null;
  const { sheet, dispatch } = useSheetSelection({ ...options, pointId: point?.id ?? null });
  const actions = createTaskMapActions({ ...options, points, dispatch });
  return { points, point, filter, sheet, dispatch, onFilter: setFilter, ...actions };
}

/** Nothing selected: the next task of the day, as the legend's "next point" card offers. */
function nextPointOf(points: readonly MapPoint[], selectedId: string | null) {
  const index = points.findIndex((candidate) => candidate.id === selectedId);
  if (index === -1) return points.find((point) => point.isNext) ?? points[0];
  return points[(index + 1) % points.length];
}

function createTaskMapActions({
  points,
  selectedId,
  dispatch,
  onSelectPoint,
  onDeselect,
  selectSnap,
}: Options & { readonly dispatch: (event: MapSheetEvent) => void }) {
  const select = (id: string) => {
    dispatch({ type: "select", id, snap: selectSnap });
    onSelectPoint(id);
  };
  return {
    select,
    selectNext: () => {
      const next = nextPointOf(points, selectedId);
      if (next) select(next.id);
    },
    close: () => {
      dispatch({ type: "close" });
      onDeselect?.();
    },
    legend: () => {
      dispatch({ type: "legend" });
      onDeselect?.();
    },
  };
}
export type TaskMapModel = ReturnType<typeof useTaskMap>;

function useSheetSelection({
  selectedId,
  pointId,
  onDeselect,
  selectSnap,
}: {
  readonly selectedId: string | null;
  readonly pointId: string | null;
  readonly onDeselect?: () => void;
  readonly selectSnap?: MapSheetSnap;
}) {
  const [sheet, setSheet] = useState(INITIAL_MAP_SHEET);
  const dispatch = useCallback((event: MapSheetEvent) => {
    setSheet((current) => transitionMapSheet(current, event));
  }, []);
  useEffect(() => {
    if (selectedId !== null && pointId === null) {
      setSheet(INITIAL_MAP_SHEET);
      onDeselect?.();
      return;
    }
    setSheet((current) => {
      if (current.selectedId === selectedId) return current;
      return selectedId === null
        ? INITIAL_MAP_SHEET
        : transitionMapSheet(current, { type: "select", id: selectedId, snap: selectSnap });
    });
  }, [selectedId, pointId, onDeselect, selectSnap]);
  return { sheet, dispatch };
}
