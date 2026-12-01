import { unwrap } from "@wolbachia/api-client";
import type { ApiClient, Schemas } from "@wolbachia/api-client";
import { orgScopedQueryOptions } from "../../session/org-scoped-query";
import type { SessionIdentity } from "../../session/org-scoped-query";
import { periodRange } from "../dashboard-filters";
import type { DashboardFilters } from "../dashboard-filters";

export type PrevalenceDashboard = Schemas["PrevalenceDashboard"];
export type PrevalenceMetric = Schemas["PrevalenceMetric"];
export type PrevalencePeriod = Schemas["PrevalencePeriod"];

/** Figures never survive a cohort change; the shared session fence rejects stale responses. */
export function prevalenceOptions(
  client: ApiClient,
  identity: SessionIdentity,
  request: { filters: DashboardFilters; today: string },
) {
  const { filters, today } = request;
  const range = periodRange(filters.period, today);
  const query = {
    date_from: range.dateFrom,
    date_to: range.dateTo,
    granularity: filters.granularity,
    ...(filters.center ? { center: filters.center } : {}),
    ...(filters.quadrant ? { quadrant: filters.quadrant } : {}),
  };
  return orgScopedQueryOptions(identity, {
    key: ["prevalence", "dashboard", query],
    keepPlaceholder: false,
    queryFn: async ({ signal }) =>
      unwrap(
        await client.GET("/api/v1/dashboards/prevalence/", {
          params: { query },
          signal,
        }),
      ),
  });
}
