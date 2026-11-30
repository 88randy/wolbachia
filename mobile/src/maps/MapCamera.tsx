import { Camera } from "@maplibre/maplibre-react-native";
import type { CameraRef, InitialViewState } from "@maplibre/maplibre-react-native";
import { useEffect, useRef } from "react";
import { SINGLE_POINT_ZOOM } from "./map-geo.ts";
import type { LngLatPair } from "./map-types.ts";

/** Fit once when tasks arrive. Later receipts update markers without moving the user's camera. */
export function MapCamera({
  view,
  hasFitTargets,
  locateCenter,
}: {
  readonly view: InitialViewState;
  readonly hasFitTargets: boolean;
  readonly locateCenter?: LngLatPair | null;
}) {
  const camera = useRef<CameraRef>(null);
  const hasFitted = useRef(false);
  useEffect(() => {
    if (!hasFitTargets || hasFitted.current) return;
    hasFitted.current = true;
    if ("bounds" in view && view.bounds)
      camera.current?.fitBounds(view.bounds, { padding: view.padding, duration: 0 });
    else if ("center" in view && view.center)
      camera.current?.jumpTo({ center: view.center, zoom: view.zoom });
  }, [view, hasFitTargets]);
  useEffect(() => {
    if (locateCenter)
      camera.current?.easeTo({ center: [...locateCenter], zoom: SINGLE_POINT_ZOOM, duration: 0 });
  }, [locateCenter]);
  return <Camera ref={camera} initialViewState={view} />;
}
