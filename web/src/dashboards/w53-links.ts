import { readW53Filters, w53Search } from "./w53-state";
import type { W53Filters } from "./w53-state";
import type { W53Dashboard } from "./w53-query";

type LinkFilters = W53Dashboard["totals"]["link_filters"];

/**
 * The dashboard narrowed to a figure's server filters (its week, center or quadrant), keeping the
 * other filters of the address; paging restarts.
 */
export function w53FigureSearch(
  search: Readonly<Record<string, unknown>>,
  filters: LinkFilters,
  patch: Partial<W53Filters> = {},
) {
  const base = readW53Filters({ ...search, ...filters }, filters.week);
  return w53Search({ ...base, page: 1, breakdownPage: 1, ...patch });
}
