import type { Release } from "./releases-query";

/** A release the server accepted has no blockers; any blocker means it still waits for review. */
export function releaseStatus(row: Pick<Release, "blocked_by">): "accepted" | "in_review" {
  return row.blocked_by.length === 0 ? "accepted" : "in_review";
}

/** `location` is `[lng, lat]` in the API (typed unknown); anything else means "no point". */
export function releasePoint(row: Pick<Release, "location">): { lng: number; lat: number } | null {
  const value = row.location;
  if (!Array.isArray(value) || value.length !== 2) return null;
  const [lng, lat] = value as unknown[];
  if (typeof lng !== "number" || typeof lat !== "number") return null;
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
  if (Math.abs(lng) > 180 || Math.abs(lat) > 90) return null;
  return { lng, lat };
}
