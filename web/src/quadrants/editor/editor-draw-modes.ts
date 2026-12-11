import type { TerraDraw } from "terra-draw";
import type { EditorTool } from "./editor-model";
import { DRAW_MODES } from "./terra-draw";

export function modeFor(tool: EditorTool): string {
  if (tool === "quadrant") return DRAW_MODES.polygon;
  if (tool === "block") return DRAW_MODES.block;
  if (tool === "sampling" || tool === "release") return DRAW_MODES.point;
  if (tool === "measure") return DRAW_MODES.ruler;
  return DRAW_MODES.select;
}

/** Drop every ruler line; they live only in Terra Draw, never in the draft. Returns how many. */
export function removeRulerLines(draw: TerraDraw): number {
  const ids = draw
    .getSnapshot()
    // Only the lines: their corner markers go with them (deleting both throws).
    .filter(
      (item) => item.properties["mode"] === DRAW_MODES.ruler && item.geometry.type === "LineString",
    )
    .map((item) => item.id)
    .filter((id): id is string | number => id !== undefined);
  if (ids.length) draw.removeFeatures(ids);
  return ids.length;
}
