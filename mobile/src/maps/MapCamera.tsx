import { Camera } from "@maplibre/maplibre-react-native";
import type { CameraRef, InitialViewState } from "@maplibre/maplibre-react-native";
import { useRef } from "react";
import type { LngLatPair } from "./map-types.ts";
import { useFocusMove, useInitialFit, useLocateMove } from "./use-camera-moves.ts";
import type { CameraFocus } from "./use-camera-moves.ts";

interface Props {
  readonly view: InitialViewState;
  readonly hasFitTargets: boolean;
  readonly locateCenter?: LngLatPair | null;
  readonly focus?: CameraFocus | null;
  readonly zoom: number;
}

/** Initial fit, "my location" and "next point" moves; nothing else moves the courier's camera. */
export function MapCamera({ view, hasFitTargets, locateCenter, focus = null, zoom }: Props) {
  const camera = useRef<CameraRef>(null);
  useInitialFit(camera, view, hasFitTargets);
  useLocateMove(camera, locateCenter);
  useFocusMove(camera, focus, zoom);
  return <Camera ref={camera} initialViewState={view} />;
}
