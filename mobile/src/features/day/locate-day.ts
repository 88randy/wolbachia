import type { LngLatPair } from "../../maps/map-types.ts";
import type { LocationState } from "./location.ts";

interface LocateRequest {
  readonly requestPermission: () => Promise<boolean>;
  readonly location: LocationState;
  readonly retryLocation: () => void;
  readonly onCenter: (center: LngLatPair) => void;
  readonly onNotice: (kind: LocationState["kind"]) => void;
}

/**
 * Uses the existing permission and shared foreground source; missing fixes never block the map.
 * Any known fix centers the camera, including an old one (the phone idles past the 60 s freshness
 * window all the time) and one outside the quadrant: the courier asked where they are.
 */
export async function locateDay(request: LocateRequest): Promise<void> {
  if (!(await request.requestPermission())) {
    request.onNotice("denied");
    return;
  }
  request.retryLocation();
  const { location } = request;
  if (location.kind === "granted" || location.kind === "stale") {
    request.onNotice("granted");
    request.onCenter([location.fix.lng, location.fix.lat]);
    return;
  }
  request.onNotice(location.kind === "denied" ? "searching" : location.kind);
}
