import type { MapPoint } from "./map-types.ts";
import { MAP_STATUSES } from "./task-map-presentation.ts";
import type { MapTaskStatus } from "./task-map-presentation.ts";

export type MapStatusFilter = MapTaskStatus | "all";

/** Display-only filtering never changes the downloaded plan or capture authority. */
export function filterMapPoints(points: readonly MapPoint[], filter: MapStatusFilter) {
  return filter === "all"
    ? points
    : points.filter((point) => (point.status ?? "unknown") === filter);
}

export function mapStatusCounts(points: readonly MapPoint[]) {
  return Object.fromEntries(
    Object.keys(MAP_STATUSES).map((status) => [
      status,
      points.filter((point) => (point.status ?? "unknown") === status).length,
    ]),
  ) as Record<MapTaskStatus, number>;
}
