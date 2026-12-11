import type { Draft } from "./types.ts";
import type { Snapshots } from "./store.ts";
/** A draft finished late keeps the assignment it was started with; the save trigger checks it. */
function isScopeBlocked(draft: Draft | null, current: Snapshots): boolean {
  if (draft === null || draft.isLate === true) return false;
  if (!current.assignment) return true;
  const { point } = draft;
  if (!point) return false;
  return !current.assignment.points.some((candidate) => candidate.id === point.id);
}

export function availability(draft: Draft | null, current: Snapshots) {
  const catalogChanged = Boolean(
    draft?.catalog && current.catalog && draft.catalog.version !== current.catalog.version,
  );
  return { catalogChanged, isScopeBlocked: isScopeBlocked(draft, current) };
}
