import type { MessageKey } from "@wolbachia/i18n";
import { formatDistanceValue } from "../features/day/format-distance.ts";

const EARTH_RADIUS_M = 6_371_000;
const RADIANS = Math.PI / 180;

/** Compact map copy shares the route list's locale and distance precision. */
export function formatMapDistance(
  meters: number,
  locale: string,
): { readonly key: MessageKey; readonly params: Readonly<Record<string, string>> } {
  const { unit, value } = formatDistanceValue(meters, locale);
  return {
    key: unit === "meters" ? "mobile.map.distance" : "mobile.map.distanceKm",
    params: { value },
  };
}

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
