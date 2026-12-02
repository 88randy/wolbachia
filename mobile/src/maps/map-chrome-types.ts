import type { ReactNode } from "react";

/** What the full-screen map floats above the canvas; the caller owns the data and the notices. */
export interface MapChrome {
  readonly completed: number;
  readonly total: number;
  readonly notices: MapChromeNotices;
}

/**
 * `signature` identifies the current set of notices: a dismissed pill returns when it changes.
 * `children` is the full text (and any retry/settings action) shown when the pill expands.
 */
export interface MapChromeNotices {
  readonly count: number;
  /** The highest tone among the notices: warning only for real warnings. */
  readonly tone: "info" | "warning";
  readonly signature: string;
  /** Changes when the courier asked for something that needs an answer (a locate tap that failed): the pill opens. */
  readonly reveal: number;
  readonly children: ReactNode;
}
