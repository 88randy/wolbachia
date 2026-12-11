/* eslint-disable max-lines-per-function -- fast mode (demo 2026-11-20): Terra Draw editor, split after the demo. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { TerraDraw } from "terra-draw";
import type { Map as MapLibreMap } from "maplibre-gl";
import type { EditorData } from "./use-editor-data";
import type { EditorTool } from "./editor-model";
import { geometryOf } from "./editor-model";
import type { Draft, DraftShape, History, HistoryAction, ShapeKind } from "./editor-draft";
import {
  changedShapes,
  historyReducer,
  INITIAL_HISTORY,
  removeShapes,
  upsertShape,
} from "./editor-draft";
import { featureOf, syncDraw } from "./draw-sync";
import { bindDrawEvents } from "./draw-events";
import { savedShape } from "./editor-load";
import { shapeBounds } from "./editor-features";
import { DRAW_MODES } from "./terra-draw";
import { modeFor, removeRulerLines } from "./editor-draw-modes";
import { useDraftCommands } from "./use-draft-commands";

const FIT_PADDING = 56;

/** Tool state, the single draft session with its undo history, and the Terra Draw events. */
export function useMapEditor(data: EditorData) {
  const [draw, setDraw] = useState<TerraDraw | null>(null);
  const [tool, setToolState] = useState<EditorTool>("select");
  const [history, setHistory] = useState<History>(INITIAL_HISTORY);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [vertexCount, setVertexCount] = useState(0);
  /** Bumped when ruler lines are removed: Terra Draw emits no change event for that. */
  const [rulerRevision, setRulerRevision] = useState(0);
  const mapRef = useRef<MapLibreMap | null>(null);
  const historyRef = useRef(history);
  const toolRef = useRef(tool);
  const dataRef = useRef(data);
  const mirrored = useRef<Draft | null>(null);
  const selectedRef = useRef<string | null>(null);
  const vertexRef = useRef(0);
  dataRef.current = data;

  const apply = useCallback((action: HistoryAction) => {
    const next = historyReducer(historyRef.current, action);
    if (next === historyRef.current) return;
    historyRef.current = next;
    setHistory(next);
  }, []);
  /** The change already happened on the map: record it without redrawing. */
  const record = useCallback(
    (next: Draft, mode: "commit" | "replace") => {
      mirrored.current = next;
      apply({ type: mode, next });
    },
    [apply],
  );
  const present = history.present;
  const presentNow = () => historyRef.current.present;

  const deselect = useCallback((instance: TerraDraw) => {
    const key = selectedRef.current;
    if (key && instance.getSnapshot().some((item) => item.id === key && item.properties.selected))
      instance.deselectFeature(key);
  }, []);

  // Undo, redo, discard and removal redraw the map from the draft.
  useEffect(() => {
    if (!draw || mirrored.current === present) return;
    mirrored.current = present;
    deselect(draw);
    syncDraw(draw, present.shapes);
  }, [draw, present, deselect]);

  const setTool = useCallback(
    (next: EditorTool) => {
      toolRef.current = next;
      setToolState(next);
      vertexRef.current = 0;
      setVertexCount(0);
      if (!draw) return;
      // Leaving the ruler ends its line in progress and clears every ruler line.
      if (draw.getMode() === DRAW_MODES.ruler) {
        draw.setMode(DRAW_MODES.idle);
        if (removeRulerLines(draw) > 0) setRulerRevision((current) => current + 1);
      }
      draw.setMode(modeFor(next));
    },
    [draw],
  );

  /** Bring a saved quadrant or point into the draft so it can be edited. */
  const load = useCallback(
    (kind: ShapeKind, recordId: string, select = true) => {
      if (!draw) return;
      const existing = presentNow().shapes.find((item) => item.saved?.recordId === recordId);
      let key = existing?.key;
      if (!existing) {
        const shape = savedShape(kind, {
          key: String(draw.getFeatureId()),
          recordId,
          data: dataRef.current,
        });
        if (!shape) return;
        key = shape.key;
        draw.addFeatures([featureOf(shape)]);
        record(upsertShape(presentNow(), shape), "replace");
      }
      if (!select || !key) return;
      if (toolRef.current !== "select") setTool("select");
      draw.setMode(DRAW_MODES.select);
      draw.selectFeature(key);
    },
    [draw, record, setTool],
  );

  useEffect(() => {
    if (!draw) return;
    return bindDrawEvents({
      draw,
      present: presentNow,
      record,
      data: () => dataRef.current,
      tool: () => toolRef.current,
      backToSelect: () => {
        toolRef.current = "select";
        setToolState("select");
        vertexRef.current = 0;
        setVertexCount(0);
      },
      vertices: vertexRef,
      setVertexCount,
      selected: selectedRef,
      setSelectedKey,
    });
  }, [draw, record]);

  const undo = useCallback(() => {
    // While a polygon is still being clicked, undo takes back its last corner.
    if (draw && vertexRef.current > 0 && draw.canUndo()) {
      draw.undo();
      return;
    }
    apply({ type: "undo" });
  }, [draw, apply]);
  const redo = useCallback(() => {
    if (draw && vertexRef.current > 0 && draw.canRedo()) {
      draw.redo();
      return;
    }
    apply({ type: "redo" });
  }, [draw, apply]);

  /** Escape: drop the polygon being drawn (the finished shapes stay). */
  const cancelDrawing = useCallback(() => {
    if (!draw) return;
    draw.setMode(DRAW_MODES.idle);
    draw.setMode(modeFor(toolRef.current));
    vertexRef.current = 0;
    setVertexCount(0);
  }, [draw]);

  /** Escape with the ruler: clear its lines, or leave the ruler when there are none. */
  const clearRuler = useCallback(() => {
    if (!draw) return;
    draw.setMode(DRAW_MODES.idle);
    const removed = removeRulerLines(draw);
    if (removed > 0) setRulerRevision((current) => current + 1);
    if (removed === 0) {
      toolRef.current = "select";
      setToolState("select");
      draw.setMode(DRAW_MODES.select);
      return;
    }
    draw.setMode(DRAW_MODES.ruler);
  }, [draw]);

  /** Enter: Terra Draw closes the polygon (or ends the ruler line) on a key event from its canvas. */
  const finishDrawing = useCallback(() => {
    const canvas = mapRef.current?.getCanvas();
    if (canvas && (vertexRef.current >= 3 || toolRef.current === "measure"))
      canvas.dispatchEvent(new KeyboardEvent("keyup", { key: "Enter" }));
  }, []);

  const { removeShape, revertShape, discardAll, updateShape } = useDraftCommands({
    present: presentNow,
    apply,
    record,
  });

  /** After a save: the saved shapes leave the draft and the undo steps start over. */
  const settle = useCallback((keys: ReadonlySet<string>) => {
    const next = removeShapes(presentNow(), keys);
    historyRef.current = { present: next, past: [], future: [] };
    setHistory(historyRef.current);
  }, []);

  const select = useCallback(
    (key: string) => {
      if (!draw) return;
      if (toolRef.current !== "select") setTool("select");
      draw.setMode(DRAW_MODES.select);
      draw.selectFeature(key);
    },
    [draw, setTool],
  );

  const fit = useCallback((extra?: readonly DraftShape[]) => {
    const bounds = shapeBounds(dataRef.current.quadrants, extra ?? presentNow().shapes);
    if (bounds && mapRef.current)
      mapRef.current.fitBounds(bounds, { padding: FIT_PADDING, duration: 400, maxZoom: 18 });
  }, []);

  /** Zoom to one quadrant (and keep the draft in view when it is empty). */
  const fitQuadrant = useCallback((recordId: string) => {
    const record = dataRef.current.quadrants.find((item) => item.id === recordId);
    const geometry = record ? geometryOf(record) : null;
    const bounds = geometry ? shapeBounds([], [{ geometry }]) : null;
    if (bounds && mapRef.current)
      mapRef.current.fitBounds(bounds, { padding: FIT_PADDING, duration: 400, maxZoom: 18 });
  }, []);

  const pending = useMemo(() => changedShapes(present), [present]);
  const selected = present.shapes.find((item) => item.key === selectedKey) ?? null;

  return {
    draw,
    setDraw,
    mapRef,
    tool,
    setTool,
    shapes: present.shapes,
    pending,
    pendingCount: pending.length,
    selected,
    selectedKey,
    vertexCount,
    rulerRevision,
    canUndo: history.past.length > 0 || vertexCount > 0,
    canRedo: history.future.length > 0,
    undo,
    redo,
    load,
    select,
    removeShape,
    revertShape,
    discardAll,
    updateShape,
    settle,
    cancelDrawing,
    clearRuler,
    finishDrawing,
    fit,
    fitQuadrant,
  };
}

export type MapEditor = ReturnType<typeof useMapEditor>;
