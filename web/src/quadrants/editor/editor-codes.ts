import type { EditorData } from "./use-editor-data";
import type { DraftShape, ShapeKind } from "./editor-draft";
import { nextCode } from "./editor-model";
import { holdingBlock, holdingQuadrant, vertices } from "./editor-places";
import { autoBlockOwner } from "./editor-outside";

interface CodeScope {
  data: EditorData;
  shapes: readonly DraftShape[];
}

/** Codes already used by unsaved shapes of this kind in the draft. */
function drafted({ shapes }: CodeScope, of: ShapeKind, prefix = "") {
  return shapes
    .filter((item) => item.kind === of && !item.saved && item.code.startsWith(prefix))
    .map((item) => item.code);
}

function quadrantCode(scope: CodeScope) {
  const used = scope.data.quadrants.map((item) => item.code);
  return nextCode([...used, ...drafted(scope, "quadrant")], "C-");
}

function blockCode(
  scope: CodeScope,
  geometry: Extract<DraftShape["geometry"], { type: "Polygon" }>,
) {
  const parent = holdingQuadrant(scope.data, scope.shapes, vertices(geometry));
  const prefix = `${parent?.code ?? "M"}-M`;
  const codes = scope.data.blocks
    .map((item) => item.code)
    .filter((code) => code.startsWith(prefix));
  return nextCode([...codes, ...drafted(scope, "block", prefix)], prefix);
}

function releaseCode(scope: CodeScope, location: number[]) {
  const quadrant = holdingQuadrant(scope.data, scope.shapes, [location]);
  const prefix = `${quadrant?.code ?? "PL"}-REL-P`;
  const codes = scope.data.releasePoints
    .filter((item) => quadrant && "id" in quadrant.ref && item.quadrant === quadrant.ref.id)
    .map((item) => item.code);
  return nextCode([...codes, ...drafted(scope, "release", prefix)], prefix);
}

function samplingCode(scope: CodeScope, location: number[]) {
  const block = holdingBlock(scope.data, scope.shapes, location);
  const owner = block ? undefined : autoBlockOwner(scope.data, scope.shapes, location);
  const prefix = `${block?.code ?? (owner ? `${owner.code}-M1` : "P")}-P`;
  const codes = scope.data.points
    .filter((item) => block && "id" in block.ref && item.block === block.ref.id)
    .map((item) => item.code);
  return nextCode([...codes, ...drafted(scope, "sampling", prefix)], prefix);
}

/** Suggested name of a new shape, counting the names already used in the draft. */
export function suggestCode(kind: ShapeKind, geometry: DraftShape["geometry"], scope: CodeScope) {
  if (kind === "quadrant") return quadrantCode(scope);
  if (geometry.type === "Polygon") return blockCode(scope, geometry);
  if (kind === "release") return releaseCode(scope, geometry.coordinates);
  return samplingCode(scope, geometry.coordinates);
}
