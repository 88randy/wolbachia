import type { GeoJSONStoreFeatures, TerraDraw } from "terra-draw";
import type { EditorData } from "./use-editor-data";
import type { EditorTool, PointKind } from "./editor-model";
import type { Draft, DraftShape, ShapeKind } from "./editor-draft";
import { upsertShape } from "./editor-draft";
import { suggestCode } from "./editor-codes";
import { DRAFT_FLAG, roundedGeometry } from "./draw-sync";
import { DRAW_MODES } from "./terra-draw";

const MIN_CORNERS_OPEN_RING = 2;

type Geometry = DraftShape["geometry"];
type PolygonGeometry = Extract<Geometry, { type: "Polygon" }>;
type PointGeometry = Extract<Geometry, { type: "Point" }>;

/** What the Terra Draw events need from the editor: the draft, the tool and the UI counters. */
export interface DrawBindings {
  draw: TerraDraw;
  present: () => Draft;
  record: (next: Draft, mode: "commit" | "replace") => void;
  data: () => EditorData;
  tool: () => EditorTool;
  backToSelect: () => void;
  vertices: { current: number };
  setVertexCount: (count: number) => void;
  selected: { current: string | null };
  setSelectedKey: (key: string | null) => void;
}

const isPolygonMode = (mode: string) => mode === DRAW_MODES.polygon || mode === DRAW_MODES.block;

interface Finished<G> {
  id: string | number;
  mode: string;
  geometry: G;
}

function addPolygon(bind: DrawBindings, { id, mode, geometry }: Finished<PolygonGeometry>) {
  const kind: ShapeKind = mode === DRAW_MODES.block ? "block" : "quadrant";
  const data = bind.data();
  const shape: DraftShape = {
    key: String(id),
    kind,
    geometry,
    code: suggestCode(kind, geometry, { data, shapes: bind.present().shapes }),
    centerId: kind === "quadrant" ? (data.centers[0]?.id ?? "") : "",
    saved: null,
  };
  bind.draw.updateFeatureProperties(id, { kind, [DRAFT_FLAG]: true });
  bind.record(upsertShape(bind.present(), shape), "commit");
  // The new quadrant stays selected so its corners can be adjusted right away.
  bind.backToSelect();
  bind.draw.setMode(DRAW_MODES.select);
  bind.draw.selectFeature(id);
}

function addPoint(bind: DrawBindings, { id, geometry }: Finished<PointGeometry>) {
  const kind: PointKind = bind.tool() === "release" ? "release" : "sampling";
  const shape: DraftShape = {
    key: String(id),
    kind,
    geometry,
    code: suggestCode(kind, geometry, { data: bind.data(), shapes: bind.present().shapes }),
    centerId: "",
    saved: null,
  };
  bind.draw.updateFeatureProperties(id, { kind, [DRAFT_FLAG]: true });
  bind.record(upsertShape(bind.present(), shape), "commit");
}

function moveKnown(bind: DrawBindings, known: DraftShape, geometry: Geometry) {
  if (JSON.stringify(known.geometry) === JSON.stringify(geometry)) return;
  bind.record(upsertShape(bind.present(), { ...known, geometry }), "commit");
}

function onFinish(bind: DrawBindings, id: string | number, context: { mode: string }) {
  // The ruler only measures: its lines never enter the draft, the undo steps or a save.
  if (context.mode === DRAW_MODES.ruler) return;
  const feature = bind.draw.getSnapshotFeature(id);
  const geometry = feature ? roundedGeometry(feature.geometry) : null;
  if (!geometry) return;
  const known = bind.present().shapes.find((item) => item.key === String(id));
  if (known) moveKnown(bind, known, geometry);
  else if (isPolygonMode(context.mode) && geometry.type === "Polygon")
    addPolygon(bind, { id, mode: context.mode, geometry });
  else if (context.mode === DRAW_MODES.point && geometry.type === "Point")
    addPoint(bind, { id, mode: context.mode, geometry });
}

function onChange(bind: DrawBindings) {
  const mode = bind.draw.getMode();
  if (!isPolygonMode(mode)) return;
  const drawing = bind.draw
    .getSnapshot()
    .find(
      (item: GeoJSONStoreFeatures) =>
        item.properties["mode"] === mode && !item.properties[DRAFT_FLAG],
    );
  const ring = drawing?.geometry.type === "Polygon" ? drawing.geometry.coordinates[0] : [];
  // An open ring repeats the cursor and closing positions.
  const count = Math.max((ring?.length ?? 0) - MIN_CORNERS_OPEN_RING, 0);
  if (count === bind.vertices.current) return;
  bind.vertices.current = count;
  bind.setVertexCount(count);
}

function onSelect(bind: DrawBindings, id: string | number) {
  const key = String(id);
  if (!bind.present().shapes.some((item) => item.key === key)) return;
  bind.selected.current = key;
  bind.setSelectedKey(key);
}

function onDeselect(bind: DrawBindings) {
  bind.selected.current = null;
  bind.setSelectedKey(null);
}

/** Subscribes the editor to the Terra Draw events; returns the unsubscribe. */
export function bindDrawEvents(bind: DrawBindings) {
  const finish = (id: string | number, context: { mode: string }) => {
    onFinish(bind, id, context);
  };
  const change = () => {
    onChange(bind);
  };
  const select = (id: string | number) => {
    onSelect(bind, id);
  };
  const deselect = () => {
    onDeselect(bind);
  };
  bind.draw.on("finish", finish);
  bind.draw.on("change", change);
  bind.draw.on("select", select);
  bind.draw.on("deselect", deselect);
  return () => {
    bind.draw.off("finish", finish);
    bind.draw.off("change", change);
    bind.draw.off("select", select);
    bind.draw.off("deselect", deselect);
  };
}
