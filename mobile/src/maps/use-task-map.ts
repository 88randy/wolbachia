import { useCallback, useEffect, useMemo, useState } from "react";
import { filterMapPoints } from "./map-status-filter.ts";
import type { MapStatusFilter } from "./map-status-filter.ts";
import type { MapPoint } from "./map-types.ts";
import { INITIAL_MAP_SHEET, transitionMapSheet } from "./map-sheet-state.ts";
import type { MapSheetEvent } from "./map-sheet-state.ts";
interface Options {
  readonly points: readonly MapPoint[];
  readonly selectedId: string | null;
  readonly onSelectPoint: (id: string) => void;
  readonly onDeselect?: () => void;
}

/** Only presentation is local; capture and live data remain with the caller. */
export function useTaskMap({ points: allPoints, selectedId, onSelectPoint, onDeselect }: Options) {
  const [filter, setFilter] = useState<MapStatusFilter>("all");
  const points = useMemo(() => filterMapPoints(allPoints, filter), [allPoints, filter]);
  const point = points.find((candidate) => candidate.id === selectedId) ?? null;
  const { sheet, dispatch } = useSheetSelection({
    selectedId,
    pointId: point?.id ?? null,
    onDeselect,
  });
  return {
    points,
    point,
    filter,
    sheet,
    dispatch,
    onFilter: setFilter,
    ...createTaskMapActions({ points, selectedId, dispatch, onSelectPoint, onDeselect }),
  };
}

function createTaskMapActions({
  points,
  selectedId,
  dispatch,
  onSelectPoint,
  onDeselect,
}: Options & { readonly dispatch: (event: MapSheetEvent) => void }) {
  const select = (id: string) => {
    dispatch({ type: "select", id });
    onSelectPoint(id);
  };
  return {
    select,
    selectNext: () => {
      const index = points.findIndex((candidate) => candidate.id === selectedId);
      const next = points[(index + 1) % points.length];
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
}: {
  readonly selectedId: string | null;
  readonly pointId: string | null;
  readonly onDeselect?: () => void;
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
        : transitionMapSheet(current, { type: "select", id: selectedId });
    });
  }, [selectedId, pointId, onDeselect]);
  return { sheet, dispatch };
}
