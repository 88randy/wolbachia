import type { CenterView } from "./map-geo.ts";

let current: CenterView | null = null;

/** The day service hands over the bootstrap's `map_view` (persisted in the bundle meta, #462). */
export function rememberMapView(view: CenterView | null): void {
  current = view;
}

/** Read synchronously when a map mounts; null until the day bundle was read once. */
export function cachedMapView(): CenterView | null {
  return current;
}

/** A finite WGS84 center and a web zoom, else null (an older server omits the field). */
export function parseMapView(value: unknown): CenterView | null {
  if (typeof value !== "object" || value === null) return null;
  const { longitude, latitude, zoom } = value as Record<string, unknown>;
  const view = { longitude, latitude, zoom };
  if (!Object.values(view).every((n) => typeof n === "number" && Number.isFinite(n))) return null;
  const valid = view as CenterView;
  const inRange =
    Math.abs(valid.longitude) <= 180 &&
    Math.abs(valid.latitude) <= 90 &&
    valid.zoom >= 0 &&
    valid.zoom <= 22;
  return inRange ? valid : null;
}
