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

/** Token colors only (CSS variables), so both themes repaint the same patterns. */
export const HEAT_BACKGROUND: Readonly<Record<HeatLevel, string>> = {
  unavailable:
    "repeating-linear-gradient(90deg, var(--color-line-strong) 0 1px, transparent 1px 8px), var(--color-surface-muted)",
  low: "radial-gradient(var(--color-action) 1.5px, transparent 1.6px) 0 0 / 8px 8px, var(--color-tint)",
  medium:
    "repeating-linear-gradient(45deg, var(--color-action) 0 2px, transparent 2px 7px), var(--color-tint)",
  high: "repeating-linear-gradient(45deg, var(--color-navy) 0 2px, transparent 2px 6px), repeating-linear-gradient(-45deg, var(--color-navy) 0 2px, transparent 2px 6px), var(--color-action)",
};
