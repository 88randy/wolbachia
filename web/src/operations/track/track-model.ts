import type { Schemas } from "@wolbachia/api-client";

export const TRACK_PERMISSION = "courier_track.read";

const MINUTE_MS = 60_000;
/** Default of the rule `track_upload_interval_seconds`; used when the value in force is unreadable. */
export const DEFAULT_UPLOAD_INTERVAL_SECONDS = 300;
/** Rule key and the permission that reads it (supervisors hold it by default). */
export const UPLOAD_INTERVAL_KEY = "track_upload_interval_seconds";
export const RULE_READ_PERMISSION = "rule_parameter.read";

/** A position is stale after two missed uploads. */
export function staleAfterMinutes(uploadIntervalSeconds: number) {
  return (2 * uploadIntervalSeconds) / 60;
}

export type LngLat = [number, number];

/** Whole minutes since the phone recorded the position, measured at `now` (epoch ms). */
export function positionAge(
  recordedAt: string,
  now: number,
  staleAfter = staleAfterMinutes(DEFAULT_UPLOAD_INTERVAL_SECONDS),
) {
  const elapsed = Math.max(0, now - Date.parse(recordedAt));
  return {
    minutes: Math.floor(elapsed / MINUTE_MS),
    isStale: elapsed > staleAfter * MINUTE_MS,
  };
}

/** One line per segment, so a gap between uploads is never drawn as a straight jump. */
export function trackLines(segments: readonly Schemas["TrackSegmentRead"][]): LngLat[][] {
  return segments
    .map((segment) => segment.positions.map(([, lat, lng]): LngLat => [Number(lng), Number(lat)]))
    .filter((line) => line.length > 0);
}
