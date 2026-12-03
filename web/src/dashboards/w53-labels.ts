import type { MessageKey } from "@wolbachia/i18n";
import type { HeatLevel } from "./heat-levels";
import type { W53Group } from "./w53-state";

export const GROUP_LABELS = {
  quadrant: "analytics.w53.breakdownQuadrant",
  center: "analytics.w53.breakdownCenter",
} as const satisfies Record<W53Group, MessageKey>;

export const BREAKDOWN_TITLES = {
  quadrant: "analytics.w53.breakdownTitleQuadrant",
  center: "analytics.w53.breakdownTitleCenter",
} as const satisfies Record<W53Group, MessageKey>;

export const HEAT_LABELS = {
  unavailable: "analytics.w53.heatUnavailable",
  low: "analytics.w53.heatLow",
  medium: "analytics.w53.heatMedium",
  high: "analytics.w53.heatHigh",
} as const satisfies Record<HeatLevel, MessageKey>;
