import { unwrap } from "@wolbachia/api-client";
import type { ApiClient, Schemas } from "@wolbachia/api-client";
import { orgScopedQueryOptions } from "../../session/org-scoped-query";
import type { SessionIdentity } from "../../session/org-scoped-query";
import { periodRange } from "../dashboard-filters";
import type { DashboardFilters } from "../dashboard-filters";

export type Figure = Schemas["Figure"];
export type OperationsDashboard = Schemas["OperationsDashboard"];
export type FigureComparison = Schemas["FigureComparison"];
export type FigureComparisonRow = Schemas["FigureComparisonRow"];

/** Operations figures in display order; the API sends them keyed by these codes. */
export const OPERATIONS_METRICS = [
  "tasks_planned",
  "tasks_done",
  "coverage",
  "couriers_in_field",
  "incidents_open",
  "incidents_closed",
  "fuel_litres_per_km",
  "supply",
  "sync",
] as const;
export type OperationsMetric = (typeof OPERATIONS_METRICS)[number];
export const COMPARE_METRICS = ["prevalence", ...OPERATIONS_METRICS] as const;
export type CompareMetric = (typeof COMPARE_METRICS)[number];
export type CompareGroup = "center" | "quadrant";

export const COMPARE_PAGE_SIZE = 25;

export function areaQuery(filters: DashboardFilters, today: string) {
  const range = periodRange(filters.period, today);
  return {
    date_from: range.dateFrom,
    date_to: range.dateTo,
    ...(filters.center ? { center: filters.center } : {}),
    ...(filters.quadrant ? { quadrant: filters.quadrant } : {}),
  };
}

/** Figures never survive a cohort change; the shared session fence rejects stale responses. */
export function operationsOptions(
  client: ApiClient,
  identity: SessionIdentity,
  request: { filters: DashboardFilters; today: string },
) {
  const query = areaQuery(request.filters, request.today);
  return orgScopedQueryOptions(identity, {
    key: ["figures", "operations", query],
    keepPlaceholder: false,
    queryFn: async ({ signal }) =>
      unwrap(await client.GET("/api/v1/dashboards/operations/", { params: { query }, signal })),
  });
}

export interface CompareRequest {
  filters: DashboardFilters;
  today: string;
  metric: CompareMetric;
  group: CompareGroup;
  page: number;
}

export function compareOptions(
  client: ApiClient,
  identity: SessionIdentity,
  request: CompareRequest,
) {
  const query = {
    ...areaQuery(request.filters, request.today),
    metric: request.metric,
    group_by: request.group,
    page: request.page,
    page_size: COMPARE_PAGE_SIZE,
  };
  return orgScopedQueryOptions(identity, {
    key: ["figures", "compare", query],
    keepPlaceholder: false,
    queryFn: async ({ signal }) =>
      unwrap(await client.GET("/api/v1/dashboards/compare/", { params: { query }, signal })),
  });
}
