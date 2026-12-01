import { unwrap } from "@wolbachia/api-client";
import type { Schemas } from "@wolbachia/api-client";
import type { TableQueryConfig, TableState } from "../data-table/table-types";
import { orgScopedQueryOptions } from "../session/org-scoped-query";
import type { RuleScope } from "./rules-query";

export type BandVersion = Schemas["EntomologyBandVersion"];
export type BandBound = Schemas["EntomologyBandBound"];
export const BAND_READ = "entomology_band_version.read";
export const BAND_CREATE = "entomology_band_version.create";
export const BAND_RESOURCE = "entomology-band-versions";
export const BAND_PAGE_SIZE = 25;
export const BAND_METRICS = ["icp", "irp", "breteau"] as const;
export const BAND_CODES = ["low", "moderate", "high"] as const;

export const BAND_TABLE: TableQueryConfig = {
  paging: "page",
  pageSize: BAND_PAGE_SIZE,
  sortableIds: [],
  supportsVoided: false,
  filters: [
    {
      key: "metric",
      kind: "select",
      labelKey: "rules.bands.metric",
      options: BAND_METRICS.map((metric) => ({
        value: metric,
        labelKey: `rules.bandMetric.${metric}`,
      })),
    },
  ],
};

/** The server owns organization isolation, metric filtering and newest-first history paging. */
export function bandVersionsOptions(scope: RuleScope, state: TableState) {
  const metric = BAND_METRICS.find((value) => value === state.filters["metric"]);
  return orgScopedQueryOptions(scope.identity, {
    key: [BAND_RESOURCE, state],
    queryFn: async ({ signal }) =>
      unwrap(
        await scope.client.GET("/api/v1/entomology-band-versions/", {
          params: { query: { page: state.page, page_size: BAND_PAGE_SIZE, metric } },
          signal,
        }),
      ),
  });
}
