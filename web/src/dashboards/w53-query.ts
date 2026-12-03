import { unwrap } from "@wolbachia/api-client";
import type { ApiClient, Schemas } from "@wolbachia/api-client";
import { orgScopedQueryOptions } from "../session/org-scoped-query";
import type { SessionIdentity } from "../session/org-scoped-query";
import { W53_PAGE_SIZE, W53_TREND_WEEKS } from "./w53-state";
import type { W53Filters } from "./w53-state";

export type W53Dashboard = Schemas["W53Dashboard"];
export type W53Block = Schemas["W53Block"];
export type W53Metric = Schemas["W53Metric"];
export type W53TrendWeek = Schemas["W53TrendWeek"];
export type W53GroupRow = Schemas["W53Group"];

/** W53 keeps its selected week and page independent from the generic period dashboards. */
export function w53Options(client: ApiClient, identity: SessionIdentity, filters: W53Filters) {
  const query = {
    week: filters.week,
    page: filters.page,
    page_size: W53_PAGE_SIZE,
    weeks: W53_TREND_WEEKS,
    group_by: filters.groupBy,
    ...(filters.breakdownPage > 1 ? { breakdown_page: filters.breakdownPage } : {}),
    ...(filters.center ? { center: filters.center } : {}),
    ...(filters.quadrant ? { quadrant: filters.quadrant } : {}),
  };
  return orgScopedQueryOptions(identity, {
    key: ["w53", query],
    queryFn: async ({ signal }) =>
      unwrap(await client.GET("/api/v1/dashboards/entomology/", { params: { query }, signal })),
  });
}
