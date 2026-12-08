export type MetricKind = "value" | "pending" | "zero" | "none";

/**
 * Reads what the API said about one index. A number is shown only when the API sent one; an
 * index whose protocol is not verified is "pending", never a number or a zero (decision 207).
 */
export function metricKind(value: number | null, reason: string | null): MetricKind {
  if (reason === "protocol_not_verified") return "pending";
  if (reason === "zero_denominator") return "zero";
  return value === null ? "none" : "value";
}

/** The API's `percent` unit is the only one that carries a sign on screen. */
export function isPercent(unit: string): boolean {
  return unit === "percent";
}
