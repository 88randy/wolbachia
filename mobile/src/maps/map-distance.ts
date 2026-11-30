const EARTH_RADIUS_M = 6_371_000;
const RADIANS = Math.PI / 180;

/** Straight-line distance from a known foreground fix, shared by today's and historical cards. */
export function distanceToPoint(
  point: { readonly lat: number; readonly lng: number },
  fix: { readonly lat: number; readonly lng: number },
): number {
  const lat = (point.lat - fix.lat) * RADIANS;
  const lng = (point.lng - fix.lng) * RADIANS;
  const arc =
    Math.sin(lat / 2) ** 2 +
    Math.cos(point.lat * RADIANS) * Math.cos(fix.lat * RADIANS) * Math.sin(lng / 2) ** 2;
  return EARTH_RADIUS_M * 2 * Math.asin(Math.min(1, Math.sqrt(arc)));
}
