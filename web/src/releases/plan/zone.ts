/* eslint-disable complexity -- build phase (2026-12-01): split in the hardening pass. */
type Position = readonly number[];
type Ring = readonly Position[];

function inRing(point: Position, ring: Ring): boolean {
  const [x = 0, y = 0] = point;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi = 0, yi = 0] = ring[i] ?? [];
    const [xj = 0, yj = 0] = ring[j] ?? [];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/**
 * Whether a [lng, lat] point is inside a GeoJSON Polygon (holes excluded). This only filters the
 * picker; the backend revalidates the zone. shortcut: boundary points are not special-cased,
 * upgrade if a point exactly on the border must be offered.
 */
export function pointInZone(geometry: unknown, point: Position): boolean {
  const rings = (geometry as { type?: unknown; coordinates?: unknown } | null | undefined)
    ?.coordinates;
  if ((geometry as { type?: unknown } | null | undefined)?.type !== "Polygon") return false;
  if (!Array.isArray(rings) || rings.length === 0) return false;
  const [outer, ...holes] = rings as Ring[];
  return Boolean(outer) && inRing(point, outer ?? []) && !holes.some((hole) => inRing(point, hole));
}
