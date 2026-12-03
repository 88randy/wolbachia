import styles from "./heat-levels.module.css";

/**
 * Heat map levels of the block average, relative to the highest block shown: one hue from light
 * to dark, and a pattern per level so the level is never told by color alone. They are a reading
 * aid, not risk categories (no thresholds are applied to the egg average).
 */
export const HEAT_LEVELS = ["unavailable", "low", "medium", "high"] as const;
export type HeatLevel = (typeof HEAT_LEVELS)[number];

const LOW_SHARE = 1 / 3;
const MEDIUM_SHARE = 2 / 3;

export function heatLevel(value: number | null, max: number): HeatLevel {
  if (value === null) return "unavailable";
  const share = max > 0 ? value / max : 0;
  if (share <= LOW_SHARE) return "low";
  return share <= MEDIUM_SHARE ? "medium" : "high";
}

export function heatMax(values: readonly (number | null)[]): number {
  return values.reduce<number>((max, value) => Math.max(max, value ?? 0), 0);
}

/** Pattern class per level (`heat-levels.module.css`), token colors only. */
export const HEAT_CLASS: Readonly<Record<HeatLevel, string>> = {
  unavailable: styles.unavailable ?? "",
  low: styles.low ?? "",
  medium: styles.medium ?? "",
  high: styles.high ?? "",
};
