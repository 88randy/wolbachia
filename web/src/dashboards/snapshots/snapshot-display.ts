import type { MessageKey } from "@wolbachia/i18n";
import type { LinkProps } from "@tanstack/react-router";
import { epiWeekRange } from "../epi-week";
import type { EpiConvention } from "../epi-week";
import { figureReasonKey } from "../figures/figure-reason";
import type { MetricSnapshot } from "./snapshot-query";

const WEEK_DIGITS = 2;

/** `2026-W07`, the label the week filters and links of the dashboards use. */
export function weekLabel(snapshot: Pick<MetricSnapshot, "epi_year" | "epi_week">): string {
  return `${String(snapshot.epi_year)}-W${String(snapshot.epi_week).padStart(WEEK_DIGITS, "0")}`;
}

/** Prevalence is the only figure whose contract says its unit; the larval ones carry none here. */
export function isPercent(metric: string): boolean {
  return metric === "prevalence";
}

/**
 * Why a figure has no value. The API sends a code, never text; an unknown code still says the
 * value is unavailable instead of a blank.
 */
export function snapshotReasonKey(reason: string): MessageKey {
  return reason === "protocol_not_verified"
    ? "snapshots.reason.protocolNotVerified"
    : figureReasonKey(reason);
}

/** The week's calendar dates in the convention the snapshot was frozen under. */
export function weekDates(snapshot: MetricSnapshot): { from: string; to: string } | null {
  const range = epiWeekRange(weekLabel(snapshot), snapshot.epi_convention as EpiConvention);
  if (range === null) return null;
  return { from: isoDay(range.start), to: isoDay(range.end) };
}

function isoDay(day: Date): string {
  return day.toISOString().slice(0, "YYYY-MM-DD".length);
}

/** The sum of the excluded records, or null when the API sent no counts. */
export function excludedTotal(exclusions: unknown): number | null {
  if (typeof exclusions !== "object" || exclusions === null) return null;
  const counts = Object.values(exclusions).filter(
    (count): count is number => typeof count === "number",
  );
  return counts.length === 0 ? null : counts.reduce((sum, count) => sum + count, 0);
}

/**
 * The records behind a figure: that week's samples (prevalence) or larval surveys, in the same
 * zone. They show as they are today; the snapshot keeps the counts of its cutoff.
 */
export function sourceLink(snapshot: MetricSnapshot): LinkProps | undefined {
  const dates = weekDates(snapshot);
  if (dates === null) return undefined;
  const search = {
    date_from: dates.from,
    date_to: dates.to,
    ...(snapshot.center === null ? {} : { center: snapshot.center }),
    ...(snapshot.quadrant === null ? {} : { quadrant: snapshot.quadrant }),
  };
  return isPercent(snapshot.metric)
    ? { to: "/dashboards/prevalence/samples", search }
    : { to: "/lab/larval-surveys", search };
}
