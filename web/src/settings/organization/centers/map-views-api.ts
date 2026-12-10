import { unwrap } from "@wolbachia/api-client";
import type { Schemas } from "@wolbachia/api-client";
import { orgScopedQueryOptions } from "../../../session/org-scoped-query";
import type { CentersScope } from "./centers-api";

export type MapViewRow = Schemas["MapView"];

/** The current view of the organization (`center` null) and of each center that has one. */
export function mapViewsOptions(scope: CentersScope) {
  return orgScopedQueryOptions(scope.identity, {
    key: ["map-views"],
    queryFn: async ({ signal }) =>
      unwrap(await scope.client.GET("/api/v1/map-views/", { signal })).results,
  });
}

/** Quadrants of `center` that no offline extract contains (first page, with the total). */
export function uncoveredOptions(scope: CentersScope, center: string) {
  return orgScopedQueryOptions(scope.identity, {
    key: ["map-extracts", "uncovered", center],
    queryFn: async ({ signal }) =>
      unwrap(
        await scope.client.GET("/api/v1/map-extracts/uncovered-quadrants/", {
          params: { query: { center } },
          signal,
        }),
      ),
  });
}
