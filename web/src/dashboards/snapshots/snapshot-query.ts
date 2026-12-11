import { unwrap } from "@wolbachia/api-client";
import type { Schemas } from "@wolbachia/api-client";
import type { MessageKey } from "@wolbachia/i18n";
import type { QueryClient } from "@tanstack/react-query";
import { toFilterParams } from "../../data-table/table-state";
import type { TableQueryConfig, TableState } from "../../data-table/table-types";
import type { LabScope } from "../../lab/lab-query";
import { CENTER_LOOKUP, QUADRANT_LOOKUP } from "../../lookups/lookup-sources";
import { invalidateOrgScoped, orgScopedQueryOptions } from "../../session/org-scoped-query";

export type MetricSnapshot = Schemas["Snapshot"];
export type FreezeRequest = Schemas["FreezeRequest"];
export type SnapshotMetric = FreezeRequest["metric"];

const ROOT = "metric-snapshots";
export const SNAPSHOT_PAGE_SIZE = 25;

export const SNAPSHOT_METRICS = ["prevalence", "ipp", "icpp", "icp", "irp", "breteau"] as const;

export const SNAPSHOT_METRIC_LABELS = {
  prevalence: "figures.metric.prevalence",
  ipp: "larval.metric.ipp",
  icpp: "larval.metric.icpp",
  icp: "larval.metric.icp",
  irp: "larval.metric.irp",
  breteau: "larval.metric.breteau",
} as const satisfies Record<SnapshotMetric, MessageKey>;

/** A metric code the API may send that this screen does not know falls back to its code. */
export function isSnapshotMetric(code: string): code is SnapshotMetric {
  return code in SNAPSHOT_METRIC_LABELS;
}

/** The API orders by newest week, then metric, then newest revision: the list has no sort. */
export const SNAPSHOT_TABLE: TableQueryConfig = {
  paging: "page",
  pageSize: SNAPSHOT_PAGE_SIZE,
  sortableIds: [],
  supportsVoided: false,
  filters: [
    {
      kind: "select",
      key: "metric",
      labelKey: "snapshots.filter.metric",
      options: SNAPSHOT_METRICS.map((value) => ({
        value,
        labelKey: SNAPSHOT_METRIC_LABELS[value],
      })),
    },
    {
      kind: "text",
      key: "epi_year",
      labelKey: "snapshots.filter.epiYear",
      maxLength: 4,
      format: "positive-integer",
      input: "text",
    },
    {
      kind: "text",
      key: "epi_week",
      labelKey: "snapshots.filter.epiWeek",
      maxLength: 2,
      format: "positive-integer",
      input: "text",
    },
    {
      kind: "text",
      key: "center",
      labelKey: "snapshots.filter.center",
      maxLength: 36,
      input: "lookup",
      lookup: CENTER_LOOKUP,
    },
    {
      kind: "text",
      key: "quadrant",
      labelKey: "snapshots.filter.quadrant",
      maxLength: 36,
      input: "lookup",
      lookup: QUADRANT_LOOKUP,
    },
  ],
};

export function snapshotOptions(scope: LabScope, state: TableState) {
  const query = { ...toFilterParams(state), page: state.page, page_size: SNAPSHOT_PAGE_SIZE };
  return orgScopedQueryOptions(scope.identity, {
    key: [ROOT, "list", state],
    queryFn: async ({ signal }) =>
      unwrap(await scope.client.GET("/api/v1/metric-snapshots/", { params: { query }, signal })),
  });
}

/** Centers the user may pick when freezing: the first page, as the filter pickers do. */
export function snapshotCentersOptions(scope: LabScope) {
  return orgScopedQueryOptions(scope.identity, {
    key: [ROOT, "centers"],
    queryFn: async ({ signal }) => CENTER_LOOKUP.fetch(scope.client, "", signal),
  });
}

export function invalidateSnapshots(queryClient: QueryClient): Promise<void> {
  return invalidateOrgScoped(queryClient, ROOT);
}
