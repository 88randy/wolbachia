import { unwrap } from "@wolbachia/api-client";
import type { operations } from "@wolbachia/api-client";
import type { TableQueryConfig, TableState } from "../../data-table/table-types";
import type { LabScope } from "../../lab/lab-query";
import { orgScopedQueryOptions } from "../../session/org-scoped-query";

type SampleQuery = NonNullable<operations["wolbachia_samples_list"]["parameters"]["query"]>;

const COHORT_OPTIONS = [
  { value: "valid", labelKey: "analytics.w54.valid" },
  { value: "positive", labelKey: "analytics.w54.positive" },
  { value: "negative", labelKey: "analytics.w54.negative" },
  { value: "invalid", labelKey: "analytics.w54.invalid" },
  { value: "disputed", labelKey: "analytics.w54.disputed" },
  { value: "unreceived", labelKey: "analytics.w54.unreceived" },
  { value: "missing_result", labelKey: "analytics.w54.missingResult" },
  { value: "voided", labelKey: "analytics.w54.voided" },
  { value: "unapplied", labelKey: "analytics.w54.unapplied" },
] as const;

export const PREVALENCE_SAMPLES_TABLE: TableQueryConfig = {
  paging: "page",
  pageSize: 25,
  sortableIds: ["code", "created_at", "device_time"],
  supportsVoided: false,
  filters: [
    {
      kind: "text",
      key: "dashboard",
      labelKey: "analytics.w54.samplesTitle",
      input: "hidden",
      locked: true,
      maxLength: 10,
    },
    {
      kind: "text",
      key: "date_from",
      labelKey: "analytics.filters.period",
      input: "date-from",
      locked: true,
      dateFormat: "date",
      maxLength: 10,
    },
    {
      kind: "text",
      key: "date_to",
      labelKey: "analytics.filters.period",
      input: "date-to",
      locked: true,
      dateFormat: "date",
      maxLength: 10,
    },
    {
      kind: "text",
      key: "center",
      labelKey: "analytics.filters.center",
      input: "hidden",
      maxLength: 36,
    },
    {
      kind: "text",
      key: "quadrant",
      labelKey: "analytics.filters.quadrant",
      input: "hidden",
      maxLength: 36,
    },
    { kind: "text", key: "code", labelKey: "lab.results.filter", maxLength: 50 },
    {
      kind: "select",
      key: "cohort_status",
      labelKey: "analytics.w54.cohort",
      defaultValue: "valid",
      options: COHORT_OPTIONS,
    },
  ],
};

/** Exact server cohort; ordinary pending/voided flags cannot widen a prevalence source list. */
export function prevalenceSamplesQuery(state: TableState): SampleQuery {
  const cohort = COHORT_OPTIONS.find((option) => option.value === state.filters["cohort_status"]);
  return {
    dashboard: "prevalence",
    cohort_status: cohort?.value ?? "valid",
    ...sourceFilters(state),
    ...(state.isSortExplicit && state.sort
      ? { ordering: `${state.sort.direction === "desc" ? "-" : ""}${state.sort.id}` }
      : {}),
    page: state.page,
    page_size: PREVALENCE_SAMPLES_TABLE.pageSize,
  };
}

function sourceFilters(state: TableState): Record<string, string> {
  const selected: Record<string, string> = {};
  for (const key of ["date_from", "date_to", "center", "quadrant", "code"]) {
    const value = state.filters[key];
    if (value) selected[key] = value;
  }
  return selected;
}

/** The API requires both dates (at most 366 days apart); without them nothing is queried. */
export const hasPeriod = (state: TableState) =>
  Boolean(state.filters["date_from"] && state.filters["date_to"]);

export function prevalenceSamplesOptions(scope: LabScope, state: TableState) {
  const query = prevalenceSamplesQuery(state);
  return {
    ...orgScopedQueryOptions(scope.identity, {
      key: ["prevalence", "samples", query],
      keepPlaceholder: false,
      queryFn: async ({ signal }) =>
        unwrap(await scope.client.GET("/api/v1/wolbachia-samples/", { params: { query }, signal })),
    }),
    enabled:
      hasPeriod(state) &&
      scope.identity.isSettled &&
      ["analytics.wolbachia.read", "sample.read"].every((permission) =>
        scope.identity.permissions?.includes(permission),
      ),
  };
}
