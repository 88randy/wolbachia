import type { BadgeTone } from "../ui/Badge.tsx";
import type { IconName } from "../ui/icon-paths.ts";
import type { MapTaskStatus } from "./task-map-presentation.ts";

/** Longitude first, as in GeoJSON. */
export type LngLatPair = readonly [number, number];

/** One point on the map. `statusLabel` is already translated: status is always icon + text. */
export interface MapPoint {
  readonly id: string;
  readonly lat: number;
  readonly lng: number;
  readonly label: string;
  readonly statusLabel: string;
  readonly tone: BadgeTone;
  readonly icon: IconName;
  /** What to do here, already translated ("Colocar ovitrampa"). */
  readonly actionLabel?: string;
  /** False once the task is done: the footer then offers no "Empezar". */
  readonly isStartable?: boolean;
  readonly status?: MapTaskStatus;
  readonly actionIcon?: IconName;
  /** Camera priority follows assignment completion independently of capture delivery. */
  readonly isPending?: boolean;
  /** The next point remains identifiable even before it is selected. */
  readonly isNext?: boolean;
  readonly dueDate?: string | null;
  readonly dueDateLabel?: string | null;
  readonly timingLabel?: string | null;
  readonly timingTone?: "info" | "warning";
  readonly riskLabel?: string | null;
  readonly blockLabel?: string | null;
  readonly ovitrapCode?: string | null;
  readonly lastCaptureTime?: string | null;
  readonly lastCaptureResult?: string | null;
  readonly distanceM?: number | null;
}

/** A quadrant polygon. `patternIndex` picks the dash pattern so color is never the only cue. */
export interface MapZone {
  readonly id: string;
  readonly label: string;
  readonly ring: readonly LngLatPair[];
  readonly tone: BadgeTone;
  readonly patternIndex: number;
}

/** Merida, Yucatan: demo region and fallback view. */
export const DEMO_CENTER: LngLatPair = [-89.6237, 20.9674];
export const DEMO_ZOOM = 13;
