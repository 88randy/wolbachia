import type { Schemas } from "@wolbachia/api-client";
import type { EditorData } from "./use-editor-data";
import type { DraftShape, ShapeKind } from "./editor-draft";
import { geometryOf } from "./editor-model";
import { roundPolygon, roundPosition } from "./geo-math";

interface LoadTarget {
  key: string;
  recordId: string;
  data: EditorData;
}

function polygonShape(
  kind: "quadrant" | "block",
  target: LoadTarget,
  record: Schemas["Quadrant"] | Schemas["Block"] | undefined,
): DraftShape | null {
  const geometry = record ? geometryOf(record) : null;
  if (!record || !geometry) return null;
  const original = roundPolygon(geometry);
  return {
    key: target.key,
    kind,
    geometry: original,
    code: record.code,
    centerId: "center" in record ? record.center : "",
    saved: {
      recordId: target.recordId,
      revision: record.current_version?.revision ?? 0,
      code: record.code,
      original,
    },
  };
}

function pointShape(kind: "sampling" | "release", target: LoadTarget): DraftShape | null {
  const records = kind === "sampling" ? target.data.points : target.data.releasePoints;
  const record = records.find((item) => item.id === target.recordId);
  const version = record?.current_version;
  if (!record || !version) return null;
  const point = { type: "Point" as const, coordinates: roundPosition(version.location) };
  return {
    key: target.key,
    kind,
    geometry: point,
    code: record.code,
    centerId: "",
    saved: {
      recordId: target.recordId,
      revision: version.version,
      code: record.code,
      original: point,
    },
  };
}

/** A draft shape for a saved record, or null when the record is not in the loaded data. */
export function savedShape(kind: ShapeKind, target: LoadTarget): DraftShape | null {
  const same = (item: { id: string }) => item.id === target.recordId;
  if (kind === "quadrant") return polygonShape(kind, target, target.data.quadrants.find(same));
  if (kind === "block") return polygonShape(kind, target, target.data.blocks.find(same));
  return pointShape(kind, target);
}
