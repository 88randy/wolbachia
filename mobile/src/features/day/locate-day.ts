import type { LngLatPair } from "../../maps/map-types.ts";

/** What a locate tap can report while it has no position: it never invents one. */
export type LocateNotice = "denied" | "searching" | "noFix";

interface LocateRequest {
  readonly requestPermission: () => Promise<boolean>;
  /** The same foreground reader the captures use: a fresh fix, or null after its own timeout. */
  readonly locate: () => Promise<{ readonly lat: number; readonly lng: number } | null>;
  readonly onCenter: (center: LngLatPair) => void;
  /** `null` clears the notice. */
  readonly onNotice: (kind: LocateNotice | null) => void;
}

/**
 * Locate asks the phone for a position now, as every capture does. The day's own location state
 * only follows an open shift, so it says "unavailable" on a closed one and cannot answer here.
 * Any fix centers the camera, including one outside the quadrant.
 */
export async function locateDay(request: LocateRequest): Promise<void> {
  if (!(await request.requestPermission())) {
    request.onNotice("denied");
    return;
  }
  request.onNotice("searching");
  const fix = await request.locate();
  if (fix === null) {
    request.onNotice("noFix");
    return;
  }
  request.onNotice(null);
  request.onCenter([fix.lng, fix.lat]);
}
