import { unwrap } from "@wolbachia/api-client";
import type { Schemas } from "@wolbachia/api-client";
import type { MessageKey } from "@wolbachia/i18n";
import type { QueryClient } from "@tanstack/react-query";
import { toFilterParams } from "../../data-table/table-state";
import type { TableQueryConfig, TableState } from "../../data-table/table-types";
import { CENTER_LOOKUP, QUADRANT_LOOKUP } from "../../lookups/lookup-sources";
import { invalidateOrgScoped, orgScopedQueryOptions } from "../../session/org-scoped-query";
import type { LabScope } from "../lab-query";

export type LarvalSurvey = Schemas["Survey"];
export type LarvalProtocol = Schemas["LarvalProtocol"];
export type LarvalModuleState = Schemas["LarvalModuleState"];
export type LarvalCalculation = Schemas["LarvalCalculation"];

const ROOT = "larval";
export const LARVAL_PAGE_SIZE = 25;
export const LARVAL_READ = "larval_survey.read";
export const LARVAL_CREATE = "larval_survey.create";
export const LARVAL_VOID = "larval_survey.void";
export const LARVAL_MODULE_ENABLE = "larval_module.enable";

/** Metric codes in display order; the API sends one calculation per code on every survey. */
export const LARVAL_METRICS = ["ipp", "icpp", "icp", "irp", "breteau"] as const;
export type LarvalMetric = (typeof LARVAL_METRICS)[number];

export const METRIC_LABELS = {
  ipp: "larval.metric.ipp",
  icpp: "larval.metric.icpp",
  icp: "larval.metric.icp",
  irp: "larval.metric.irp",
  breteau: "larval.metric.breteau",
} as const satisfies Record<LarvalMetric, MessageKey>;

/** Species are taxonomic names; the code the API sends maps to its label key. */
const SPECIES_LABELS: Readonly<Record<string, MessageKey>> = {
  aedes_aegypti: "larval.species.aedesAegypti",
  aedes_albopictus: "larval.species.aedesAlbopictus",
};

/** An unknown species (a newer protocol) falls back to its code, never to a blank. */
export function speciesLabelKey(code: string): MessageKey | undefined {
  return SPECIES_LABELS[code];
}

export const LARVAL_TABLE: TableQueryConfig = {
  paging: "page",
  pageSize: LARVAL_PAGE_SIZE,
  defaultOrdering: "-surveyed_on",
  sortableIds: ["surveyed_on", "code"],
  supportsVoided: true,
  filters: [
    {
      kind: "text",
      key: "date_from",
      labelKey: "larval.filter.dateFrom",
      maxLength: 10,
      input: "date-from",
      dateFormat: "date",
    },
    {
      kind: "text",
      key: "date_to",
      labelKey: "larval.filter.dateTo",
      maxLength: 10,
      input: "date-to",
      dateFormat: "date",
    },
    {
      kind: "text",
      key: "center",
      labelKey: "larval.filter.center",
      maxLength: 36,
      input: "lookup",
      lookup: CENTER_LOOKUP,
    },
    {
      kind: "text",
      key: "quadrant",
      labelKey: "larval.filter.quadrant",
      maxLength: 36,
      input: "lookup",
      lookup: QUADRANT_LOOKUP,
    },
    {
      kind: "select",
      key: "species",
      labelKey: "larval.filter.species",
      options: Object.entries(SPECIES_LABELS).map(([value, labelKey]) => ({ value, labelKey })),
    },
  ],
};

export function larvalSurveyOptions(scope: LabScope, state: TableState) {
  const query = { ...toFilterParams(state), page: state.page, page_size: LARVAL_PAGE_SIZE };
  return orgScopedQueryOptions(scope.identity, {
    key: [ROOT, "surveys", state],
    queryFn: async ({ signal }) =>
      unwrap(await scope.client.GET("/api/v1/larval-surveys/", { params: { query }, signal })),
  });
}

export function larvalProtocolsOptions(scope: LabScope) {
  return orgScopedQueryOptions(scope.identity, {
    key: [ROOT, "protocols"],
    queryFn: async ({ signal }) =>
      unwrap(await scope.client.GET("/api/v1/larval-protocols/", { signal })),
  });
}

/**
 * The module gate is a single object. The generated schema still types it as a page (a drf-spectacular
 * quirk of a `list` action), so the answer is narrowed here instead of trusted blindly.
 */
function moduleStateOf(body: unknown): LarvalModuleState {
  const candidate = body as Partial<LarvalModuleState> | null;
  const adopted = candidate?.adopted_metrics;
  return {
    enabled: candidate?.enabled === true,
    adopted_metrics: Array.isArray(adopted) ? adopted : [],
    since: candidate?.since ?? null,
  };
}

export function larvalModuleOptions(scope: LabScope) {
  return orgScopedQueryOptions(scope.identity, {
    key: [ROOT, "module"],
    queryFn: async ({ signal }) =>
      moduleStateOf(unwrap(await scope.client.GET("/api/v1/larval-module/", { signal }))),
  });
}

/** Surveys, the module gate and every dashboard figure depend on the same live counts. */
export function invalidateLarval(queryClient: QueryClient): Promise<void> {
  return invalidateOrgScoped(queryClient, ROOT);
}
