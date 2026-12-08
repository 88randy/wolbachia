import { unwrap } from "@wolbachia/api-client";
import type { ApiClient, Schemas } from "@wolbachia/api-client";
import { orgScopedQueryOptions } from "../../session/org-scoped-query";
import type { SessionIdentity } from "../../session/org-scoped-query";
import type { DashboardFilters } from "../dashboard-filters";
import { areaQuery } from "../figures/figure-query";

export type LarvalDashboard = Schemas["LarvalDashboard"];
export type LarvalFigure = Schemas["LarvalFigure"];
export type LarvalPeriod = Schemas["LarvalPeriod"];

/**
 * The key starts with the larval resource, so a new, voided or reconfigured survey (and the module
 * gate) refreshes the dashboard through the same invalidation as the W42 list.
 */
export function larvalDashboardOptions(
  client: ApiClient,
  identity: SessionIdentity,
  request: { filters: DashboardFilters; today: string },
) {
  const query = {
    ...areaQuery(request.filters, request.today),
    granularity: request.filters.granularity,
  };
  return orgScopedQueryOptions(identity, {
    key: ["larval", "dashboard", query],
    keepPlaceholder: false,
    queryFn: async ({ signal }) =>
      unwrap(await client.GET("/api/v1/dashboards/larval/", { params: { query }, signal })),
  });
}
