import {
  clampMark,
  createBox,
  hitMark,
  hitResizeCorner,
  isInsideImage,
  moveMark,
  resizeBox,
  screenToImage,
  zoomViewport,
  type AnnotationViewport,
  type BoxCorner,
  type ImagePoint,
} from "./annotation-coordinates";
import type { AnnotationCanvasProps } from "./annotation-canvas-types";
import { areMarksEqual, MAX_ANNOTATION_MARKS, type AnnotationMark } from "./annotation-state";
import type { useAnnotationSurface } from "./use-annotation-surface";

const POINTER_HIT_RADIUS = 12;
const CLICK_DISTANCE = 3;
type Surface = ReturnType<typeof useAnnotationSurface>;
export type Gesture =
  | {
      kind: "pan";
      start: ImagePoint;
      viewport: AnnotationViewport;
      canDelete: boolean;
      hasDragged: boolean;
    }
  | { kind: "box" | "point"; start: ImagePoint; screenStart: ImagePoint }
  | {
      kind: "move" | "resize";
      start: ImagePoint;
      screenStart: ImagePoint;
      index: number;
      mark: AnnotationMark;
      corner?: BoxCorner;
    };

export interface PointerOptions {
  props: AnnotationCanvasProps;
  surface: Surface;
  selected: number;
  setSelected: (index: number) => void;
  isSpaceHeld: boolean;
}
function selectionGesture(
  options: PointerOptions,
  point: ImagePoint,
  screenStart: ImagePoint,
): Gesture | undefined {
  const { props, surface, selected, setSelected } = options;
  const mark = props.marks[selected];
  const corner =
    mark?.kind === "box"
      ? hitResizeCorner(mark, point, POINTER_HIT_RADIUS / surface.viewport.scale)
      : undefined;
  if (mark && corner)
    return { kind: "resize", start: point, screenStart, index: selected, mark, corner };
  const index = hitMark(props.marks, point, POINTER_HIT_RADIUS / surface.viewport.scale);
  setSelected(index);
  const target = props.marks[index];
  return target ? { kind: "move", start: point, screenStart, index, mark: target } : undefined;
}

export function beginGesture(options: PointerOptions, screen: ImagePoint): Gesture | undefined {
  const { props, surface } = options;
  if (!props.onMarksChange || props.tool === "pan" || options.isSpaceHeld) {
    return createPanGesture(surface, screen);
  }
  const point = screenToImage(screen, surface.viewport);
  if (props.tool === "select") return selectionGesture(options, point, screen);
  if (!isInsideImage(point, props.image)) return;
  return { kind: props.tool, start: point, screenStart: screen };
}

export function createPanGesture(surface: Surface, start: ImagePoint, canDelete = false): Gesture {
  return { kind: "pan", start, viewport: surface.viewport, canDelete, hasDragged: false };
}

function deleteMarkAt(options: PointerOptions, screen: ImagePoint): void {
  const { props, surface, setSelected } = options;
  if (!props.onMarksChange) return;
  const point = screenToImage(screen, surface.viewport);
  const index = hitMark(props.marks, point, POINTER_HIT_RADIUS / surface.viewport.scale);
  if (index < 0) return;
  props.onMarksChange(props.marks.filter((_, markIndex) => markIndex !== index));
  setSelected(-1);
}

function commitPanGesture(
  options: PointerOptions,
  gesture: Extract<Gesture, { kind: "pan" }>,
  screen: ImagePoint,
): void {
  if (!gesture.canDelete || gesture.hasDragged || hasPointerMoved(gesture.start, screen)) return;
  deleteMarkAt(options, screen);
}

export function previewMark(
  gesture: Gesture,
  point: ImagePoint,
  props: AnnotationCanvasProps,
): AnnotationMark | undefined {
  if (gesture.kind === "pan") return;
  if (gesture.kind === "point") return clampMark({ kind: "point", ...point }, props.image);
  if (gesture.kind === "box")
    return createBox({ start: gesture.start, end: point, image: props.image });
  if (gesture.kind === "resize" && gesture.mark.kind === "box" && gesture.corner) {
    return resizeBox({ box: gesture.mark, corner: gesture.corner, point, image: props.image });
  }
  if ("mark" in gesture)
    return moveMark({
      mark: gesture.mark,
      delta: { x: point.x - gesture.start.x, y: point.y - gesture.start.y },
      image: props.image,
    });
  return undefined;
}

function clickMark(gesture: Gesture, props: AnnotationCanvasProps): AnnotationMark | undefined {
  if (gesture.kind === "point") return clampMark({ kind: "point", ...gesture.start }, props.image);
  if (gesture.kind !== "box") return;
  const { width, height } = props.defaultBox;
  return clampMark(
    {
      kind: "box",
      x: gesture.start.x - width / 2,
      y: gesture.start.y - height / 2,
      w: width,
      h: height,
    },
    props.image,
  );
}

export function commitGesture(options: PointerOptions, gesture: Gesture, screen: ImagePoint): void {
  const { props, surface, setSelected } = options;
  if (!props.onMarksChange) return;
  if (gesture.kind === "pan") {
    commitPanGesture(options, gesture, screen);
    return;
  }
  const point = screenToImage(screen, surface.viewport);
  const isClick = !hasPointerMoved(gesture.screenStart, screen);
  if (isClick && "index" in gesture) return;
  const mark = isClick ? clickMark(gesture, props) : previewMark(gesture, point, props);
  if (!mark) return;
  if ("index" in gesture) {
    const marks = props.marks.map((previous, index) => (index === gesture.index ? mark : previous));
    if (!areMarksEqual(marks, props.marks)) props.onMarksChange(marks);
    return;
  }
  if (props.marks.length >= MAX_ANNOTATION_MARKS) return;
  props.onMarksChange([...props.marks, mark]);
  setSelected(props.marks.length);
}

export function pinchViewport(
  points: ImagePoint[],
  previous: ImagePoint[],
  viewport: AnnotationViewport,
): AnnotationViewport {
  const [first, second] = points;
  const [oldFirst, oldSecond] = previous;
  if (!first || !second || !oldFirst || !oldSecond) return viewport;
  const distance = Math.hypot(second.x - first.x, second.y - first.y);
  const oldDistance = Math.hypot(oldSecond.x - oldFirst.x, oldSecond.y - oldFirst.y);
  if (oldDistance < 1) return viewport;
  const anchor = { x: (oldFirst.x + oldSecond.x) / 2, y: (oldFirst.y + oldSecond.y) / 2 };
  const zoomed = zoomViewport({
    viewport,
    anchor,
    scale: (viewport.scale * distance) / oldDistance,
  });
  return {
    ...zoomed,
    x: zoomed.x + (first.x + second.x) / 2 - anchor.x,
    y: zoomed.y + (first.y + second.y) / 2 - anchor.y,
  };
}

export function hasPointerMoved(start: ImagePoint, screen: ImagePoint): boolean {
  return Math.hypot(screen.x - start.x, screen.y - start.y) >= CLICK_DISTANCE;
}
