import type { Schemas } from "@wolbachia/api-client";
import { containsLocation } from "../geography/geometry";
import type { EditorData } from "./use-editor-data";
import type { DraftShape } from "./editor-draft";
import { isChanged } from "./editor-draft";
import { blocksOf, holdingQuadrant, locationOf, polygonOf } from "./editor-places";

/** A sampling point that no longer fits inside a reshaped quadrant. */
export interface OutsidePoint {
  quadrantKey: string;
  point: Schemas["SamplingPoint"];
  /** Where the user dragged it, when that spot is inside the new shape. */
  movedTo: number[] | null;
}

/** Points of a reshaped quadrant whose saved place falls outside the new shape. */
export function outsidePoints(data: EditorData, shapes: readonly DraftShape[]): OutsidePoint[] {
  const result: OutsidePoint[] = [];
  for (const quadrant of shapes) {
    if (quadrant.kind !== "quadrant" || !quadrant.saved || !isChanged(quadrant)) continue;
    const polygon = polygonOf(quadrant);
    const blockIds = new Set(
      data.blocks.filter((item) => item.quadrant === quadrant.saved?.recordId).map((i) => i.id),
    );
    for (const point of data.points) {
      const version = point.current_version;
      if (!blockIds.has(point.block) || !version || containsLocation(polygon, version.location))
        continue;
      const moved = shapes.find(
        (item) => item.kind === "sampling" && item.saved?.recordId === point.id,
      );
      const movedTo =
        moved && containsLocation(polygon, locationOf(moved)) ? locationOf(moved) : null;
      result.push({ quadrantKey: quadrant.key, point, movedTo });
    }
  }
  return result;
}

/**
 * A point outside every block falls back to one automatic block, only inside a new quadrant
 * that has no blocks of its own yet.
 */
export function autoBlockOwner(
  data: EditorData,
  shapes: readonly DraftShape[],
  location: number[],
) {
  const owner = holdingQuadrant(data, shapes, [location]);
  if (!owner || !("key" in owner.ref)) return undefined;
  return blocksOf(data, shapes, owner).length === 0 ? owner : undefined;
}
