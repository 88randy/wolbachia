import type { LngLatPair, MapZone } from "./map-types.ts";

function isInRing(point: LngLatPair, ring: readonly LngLatPair[]) {
  let isInside = false;
  for (let index = 0, previous = ring.length - 1; index < ring.length; previous = index++) {
    const start = ring[index],
      end = ring[previous];
    if (!start || !end) continue;
    const [lng, lat] = point,
      [startLng, startLat] = start,
      [endLng, endLat] = end;
    if (
      startLat > lat !== endLat > lat &&
      lng < ((endLng - startLng) * (lat - startLat)) / (endLat - startLat) + startLng
    )
      isInside = !isInside;
  }
  return isInside;
}

/** No polygon means unknown coverage; it must never manufacture an outside warning. */
export function isOutsideMapZones(point: LngLatPair, zones: readonly MapZone[]) {
  return zones.length > 0 && !zones.some((zone) => isInRing(point, zone.ring));
}
