import { COMPARE_METRICS } from "./figure-query";
import type { CompareGroup, CompareMetric } from "./figure-query";

type Search = Readonly<Record<string, string | undefined>>;

/** Metric, grouping and page from the URL; a metric the user may not read falls back to the first. */
export function readW56Search(search: Search, allowed: readonly CompareMetric[]) {
  const wanted = COMPARE_METRICS.find((metric) => metric === search["metric"]);
  const group: CompareGroup = search["group_by"] === "center" ? "center" : "quadrant";
  return {
    group,
    metric: wanted !== undefined && allowed.includes(wanted) ? wanted : allowed[0],
    page: Math.max(1, Number.parseInt(search["page"] ?? "1", 10) || 1),
  };
}

/** The search with a patch applied; `undefined` or empty values leave the address clean. */
export function searchWith(search: Search, patch: Search): Record<string, string> {
  return Object.fromEntries(
    Object.entries({ ...search, ...patch }).filter(
      (entry): entry is [string, string] => entry[1] !== undefined && entry[1] !== "",
    ),
  );
}
