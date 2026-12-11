import { useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { screenToImage, type ImagePoint } from "./annotation-coordinates";
import type { AnnotationMark } from "./annotation-state";
import {
  beginGesture,
  commitGesture,
  createPanGesture,
  hasPointerMoved,
  pinchViewport,
  previewMark,
  type Gesture,
  type PointerOptions,
} from "./annotation-gestures";

type PointerInput = ReactPointerEvent<HTMLCanvasElement>;

export function pointerPosition(
  event: { clientX: number; clientY: number },
  canvas: HTMLCanvasElement,
): ImagePoint {
  const bounds = canvas.getBoundingClientRect();
  return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
}
function moveGesture(options: PointerController, gesture: Gesture, screen: ImagePoint) {
  if (gesture.kind !== "pan") {
    return previewMark(gesture, screenToImage(screen, options.surface.viewport), options.props);
  }
  if (gesture.canDelete && !gesture.hasDragged && !hasPointerMoved(gesture.start, screen)) return;
  options.gesture.current = { ...gesture, hasDragged: true };
  options.setPanCursor("grabbing");
  options.surface.setViewport({
    ...gesture.viewport,
    x: gesture.viewport.x + screen.x - gesture.start.x,
    y: gesture.viewport.y + screen.y - gesture.start.y,
  });
  return undefined;
}

interface PointerController extends PointerOptions {
  gesture: RefObject<Gesture | undefined>;
  pointers: RefObject<Map<number, ImagePoint>>;
  setPreview: (mark: AnnotationMark | undefined) => void;
  setPanCursor: (cursor: "grab" | "grabbing" | undefined) => void;
}

function handlePointerDown(options: PointerController, event: PointerInput): void {
  const { gesture, pointers, setPreview, setPanCursor } = options;
  const isRightClick = event.button === 2 && event.pointerType === "mouse";
  if (event.button !== 0 && !isRightClick) return;
  event.preventDefault();
  event.currentTarget.focus();
  event.currentTarget.setPointerCapture(event.pointerId);
  const screen = pointerPosition(event, event.currentTarget);
  pointers.current.set(event.pointerId, screen);
  gesture.current =
    pointers.current.size !== 1
      ? undefined
      : isRightClick
        ? createPanGesture(options.surface, screen, true)
        : beginGesture(options, screen);
  setPanCursor(gesture.current?.kind === "pan" ? "grab" : undefined);
  setPreview(undefined);
}

function handlePointerMove(options: PointerController, event: PointerInput): void {
  const { gesture, pointers, setPreview } = options;
  if (!pointers.current.has(event.pointerId)) return;
  const previous = [...pointers.current.values()];
  const screen = pointerPosition(event, event.currentTarget);
  pointers.current.set(event.pointerId, screen);
  if (pointers.current.size === 2) {
    options.surface.setViewport((viewport) =>
      pinchViewport([...pointers.current.values()], previous, viewport),
    );
  } else if (gesture.current) setPreview(moveGesture(options, gesture.current, screen));
}

function handlePointerUp(options: PointerController, event: PointerInput): void {
  const { gesture, pointers, setPreview, setPanCursor } = options;
  if (!pointers.current.has(event.pointerId)) return;
  if (gesture.current)
    commitGesture(options, gesture.current, pointerPosition(event, event.currentTarget));
  pointers.current.delete(event.pointerId);
  gesture.current = undefined;
  setPreview(undefined);
  setPanCursor(undefined);
  if (event.currentTarget.hasPointerCapture(event.pointerId))
    event.currentTarget.releasePointerCapture(event.pointerId);
}

/** Transient pointer geometry never enters the audit payload or undo history. */
export function useAnnotationPointers(options: PointerOptions) {
  const gesture = useRef<Gesture | undefined>(undefined);
  const pointers = useRef(new Map<number, ImagePoint>());
  const [preview, setPreview] = useState<AnnotationMark>();
  const [panCursor, setPanCursor] = useState<"grab" | "grabbing">();
  const controller = { ...options, gesture, pointers, setPreview, setPanCursor };
  const onPointerCancel = () => {
    pointers.current.clear();
    gesture.current = undefined;
    setPreview(undefined);
    setPanCursor(undefined);
  };
  const previewIndex = gesture.current && "index" in gesture.current ? gesture.current.index : -1;
  return {
    onPointerDown: (event: PointerInput) => {
      handlePointerDown(controller, event);
    },
    onPointerMove: (event: PointerInput) => {
      handlePointerMove(controller, event);
    },
    onPointerUp: (event: PointerInput) => {
      handlePointerUp(controller, event);
    },
    onPointerCancel,
    preview,
    previewIndex,
    panCursor,
  };
}
