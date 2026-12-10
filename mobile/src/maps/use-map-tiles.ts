import { useCallback, useEffect, useState } from "react";
import { useServices } from "../app/services-context.ts";
import { cachedTilesUri } from "./map-tiles-cache.ts";

export type MapTilesState =
  | { readonly kind: "loading" }
  | { readonly kind: "ready"; readonly uri: string }
  | { readonly kind: "unavailable" };

function cachedState(): MapTilesState {
  const uri = cachedTilesUri();
  return uri === null ? { kind: "unavailable" } : { kind: "ready", uri };
}

/**
 * Cached extract first (offline). When missing, the day map preparation downloads and verifies the
 * manifest's exact file (#461); the renderer never fetches a map by itself. Never blocks other UI.
 */
export function useMapTiles(): { readonly state: MapTilesState; readonly retry: () => void } {
  const { day } = useServices();
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<MapTilesState>(() =>
    cachedTilesUri() === null ? { kind: "loading" } : cachedState(),
  );
  const isReady = state.kind === "ready";
  useEffect(() => {
    if (isReady) return undefined;
    let active = true;
    const settle = () => {
      if (active) setState(cachedState());
    };
    day.verifyMap(true).then(settle, settle);
    return () => {
      active = false;
    };
    // Runs per attempt only; `isReady` is a guard.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);
  const retry = useCallback(() => {
    setState({ kind: "loading" });
    setAttempt((value) => value + 1);
  }, []);
  return { state, retry };
}
