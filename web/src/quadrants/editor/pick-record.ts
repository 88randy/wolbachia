import type { MapLayerMouseEvent } from "react-map-gl/maplibre";
import type { ShapeKind } from "./editor-draft";

const POINT_KINDS: readonly ShapeKind[] = ["sampling", "release"];

/** The record under the pointer: a point wins over a block edge, a block over its quadrant. */
export function pickRecord(event: MapLayerMouseEvent): { id: string; kind: ShapeKind } | null {
  const hits = event.features ?? [];
  const hit =
    hits.find((item) => POINT_KINDS.includes(item.properties["kind"] as ShapeKind)) ??
    hits.find((item) => item.properties["kind"] === "block") ??
    hits[0];
  const id: unknown = hit?.properties["id"];
  const kind: unknown = hit?.properties["kind"];
  return typeof id === "string" && typeof kind === "string"
    ? { id, kind: kind as ShapeKind }
    : null;
}
