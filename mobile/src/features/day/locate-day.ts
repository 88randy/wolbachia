import type { LngLatPair } from "../../maps/map-types.ts";
import type { LocationState } from "./location.ts";

interface LocateRequest {
  readonly requestPermission: () => Promise<boolean>;
  readonly location: LocationState;
  readonly retryLocation: () => void;
  readonly onCenter: (center: LngLatPair) => void;
  readonly onNotice: (kind: LocationState["kind"]) => void;
}

/** Uses the existing permission and shared foreground source; missing fixes never block the map. */
export async function locateDay(request: LocateRequest): Promise<void> {
  if (!(await request.requestPermission())) {
    request.onNotice("denied");
    return;
  }
  request.retryLocation();
  request.onNotice(request.location.kind === "denied" ? "searching" : request.location.kind);
  if (request.location.kind === "granted")
    request.onCenter([request.location.fix.lng, request.location.fix.lat]);
}
