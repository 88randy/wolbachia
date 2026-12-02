import { mapStatusCounts } from "./map-status-filter.ts";
import type { MapStatusFilter } from "./map-status-filter.ts";
import type { MapPoint } from "./map-types.ts";
import { MAP_STATUSES } from "./task-map-presentation.ts";
import type { MapTaskStatus } from "./task-map-presentation.ts";

export interface MapFilterOption {
  readonly status: MapStatusFilter;
  readonly count: number;
}

/** "All" plus every status that has points (or is the active filter), each with its count. */
export function mapFilterOptions(
  points: readonly MapPoint[],
  filter: MapStatusFilter,
): readonly MapFilterOption[] {
  const counts = mapStatusCounts(points);
  const statuses = (Object.keys(MAP_STATUSES) as MapTaskStatus[]).filter(
    (status) => counts[status] > 0 || filter === status,
  );
  return [
    { status: "all", count: points.length },
    ...statuses.map((status) => ({ status, count: counts[status] })),
  ];
}
