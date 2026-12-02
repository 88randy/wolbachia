import type { CameraRef, InitialViewState } from "@maplibre/maplibre-react-native";
import { useEffect, useRef } from "react";
import type { RefObject } from "react";
import { SINGLE_POINT_ZOOM, centerBelowTopControls } from "./map-geo.ts";
import type { LngLatPair } from "./map-types.ts";
import { POINT_FOCUS_MAX_ZOOM, POINT_LABEL_ZOOM } from "./map-zoom.ts";

/** Camera moves the courier asked for are eased, never jumps: long enough to follow, short to feel instant. */
export const CAMERA_MOVE_MS = 400;

export interface CameraFocus {
  readonly center: LngLatPair;
  readonly nonce: number;
  /** Twice how far below the camera center the point sits (top controls minus sheet change). */
  readonly shiftDown: number;
}

type CameraHandle = RefObject<CameraRef | null>;

/** Fit once when tasks arrive. Later receipts update markers without moving the user's camera. */
export function useInitialFit(camera: CameraHandle, view: InitialViewState, hasTargets: boolean) {
  const hasFitted = useRef(false);
  useEffect(() => {
    if (!hasTargets || hasFitted.current) return;
    hasFitted.current = true;
    if ("bounds" in view && view.bounds)
      camera.current?.fitBounds(view.bounds, { padding: view.padding, duration: 0 });
    else if ("center" in view && view.center)
      camera.current?.jumpTo({ center: view.center, zoom: view.zoom });
  }, [camera, view, hasTargets]);
}

/** "My location": eases to the fix at street zoom. */
export function useLocateMove(camera: CameraHandle, center?: LngLatPair | null) {
  useEffect(() => {
    if (center)
      camera.current?.easeTo({
        center: [...center],
        zoom: SINGLE_POINT_ZOOM,
        duration: CAMERA_MOVE_MS,
      });
  }, [camera, center]);
}

/**
 * "Next point": eases to it at street zoom, keeping the user's zoom within the range where the
 * markers stay apart (a closer zoom made their labels pile up).
 */
export function useFocusMove(camera: CameraHandle, focus: CameraFocus | null, zoom: number) {
  const latest = useRef({ focus, zoom });
  latest.current = { focus, zoom };
  const nonce = focus?.nonce;
  useEffect(() => {
    const target = latest.current.focus;
    if (nonce === undefined || !target) return;
    const zoom = Math.min(Math.max(latest.current.zoom, POINT_LABEL_ZOOM), POINT_FOCUS_MAX_ZOOM);
    camera.current?.easeTo({
      center: [...centerBelowTopControls(target.center, zoom, target.shiftDown)],
      zoom,
      duration: CAMERA_MOVE_MS,
    });
  }, [camera, nonce]);
}
