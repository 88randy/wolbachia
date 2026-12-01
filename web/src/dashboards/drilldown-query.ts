import { unwrap } from "@wolbachia/api-client";
import type { ApiClient } from "@wolbachia/api-client";
import { orgScopedQueryOptions } from "../session/org-scoped-query";
import type { SessionIdentity } from "../session/org-scoped-query";

export const DRILL_PAGE_SIZE = 25;
export interface DrillScope {
  client: ApiClient;
  identity: SessionIdentity;
}
export interface ReadingFilters {
  point: string;
  week: string;
  page: number;
  code?: string;
}
export interface CountFilters {
  week: string;
  page: number;
  point?: string;
  code?: string;
  center?: string;
  quadrant?: string;
}

/** Resolve human codes before using internal IDs in existing list filters. */
export function drillBlockOptions(scope: DrillScope, code: string) {
  return orgScopedQueryOptions(scope.identity, {
    key: ["entomology", "block", code],
    keepPlaceholder: false,
    queryFn: async ({ signal }) => {
      const answer = unwrap(
        await scope.client.GET("/api/v1/blocks/", {
          params: { query: { code } },
          signal,
        }),
      );
      return answer.results.find((block) => block.code === code) ?? null;
    },
  });
}

export function drillPointsOptions(
  scope: DrillScope,
  filters: { block: string; page: number; code?: string },
) {
  return orgScopedQueryOptions(scope.identity, {
    key: ["entomology", "points", filters],
    keepPlaceholder: false,
    queryFn: async ({ signal }) =>
      unwrap(
        await scope.client.GET("/api/v1/sampling-points/", {
          params: { query: { ...filters, page_size: DRILL_PAGE_SIZE, ordering: "code" } },
          signal,
        }),
      ),
  });
}

export function drillReadingsOptions(scope: DrillScope, filters: ReadingFilters) {
  return orgScopedQueryOptions(scope.identity, {
    key: ["entomology", "readings", filters],
    keepPlaceholder: false,
    queryFn: async ({ signal }) =>
      unwrap(
        await scope.client.GET("/api/v1/readings/", {
          params: { query: { ...filters, status: "active", page_size: DRILL_PAGE_SIZE } },
          signal,
        }),
      ),
  });
}

/** The figure's filters are authoritative; the shell center must not silently replace them. */
export function drillCountsOptions(scope: DrillScope, filters: CountFilters) {
  return orgScopedQueryOptions(scope.identity, {
    key: ["entomology", "counts", filters],
    keepPlaceholder: false,
    queryFn: async ({ signal }) => {
      const answer = unwrap(
        await scope.client.GET("/api/v1/egg-counts/", {
          params: {
            query: {
              ...filters,
              include_voided: false,
              ordering: "-created_at",
              page_size: DRILL_PAGE_SIZE,
            },
          },
          signal,
        }),
      );
      // The lab API orders history by time; highlight the current result within this page.
      return {
        ...answer,
        results: [...answer.results].sort(
          (first, second) => Number(Boolean(second.is_current)) - Number(Boolean(first.is_current)),
        ),
      };
    },
  });
}
