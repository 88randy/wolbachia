import { unwrap } from "@wolbachia/api-client";
import type { Schemas } from "@wolbachia/api-client";
import { toFilterParams } from "../data-table/table-state";
import type { TableQueryConfig, TableState } from "../data-table/table-types";
import { orgScopedQueryOptions } from "../session/org-scoped-query";
import { PUBLIC_STATUS_LABELS } from "./public-counting-labels";
import type { LabScope } from "./lab-query";

export type PublicSubmissionRow = Schemas["PublicSubmissionSummary"];
export type PublicSubmissionDetail = Schemas["PublicSubmissionDetail"];
export type ContributionLinkRow = Schemas["ContributionLink"];
export const PUBLIC_PAGE_SIZE = 25;
export const PUBLIC_STATUSES = ["pending_review", "accepted", "rejected"] as const;
type Status = (typeof PUBLIC_STATUSES)[number];

/** Pending first: the queue opens filtered, and the filter is a visible, removable chip. */
export const PUBLIC_SUBMISSION_TABLE: TableQueryConfig = {
  paging: "page",
  pageSize: PUBLIC_PAGE_SIZE,
  sortableIds: [],
  supportsVoided: false,
  filters: [
    {
      kind: "select",
      key: "status",
      labelKey: "publicCounting.filter.status",
      options: PUBLIC_STATUSES.map((value) => ({
        value,
        labelKey: PUBLIC_STATUS_LABELS[value],
      })),
    },
  ],
};

const isStatus = (value: unknown): value is Status =>
  PUBLIC_STATUSES.some((status) => status === value);

export function publicSubmissionsOptions(scope: LabScope, state: TableState) {
  const status = toFilterParams(state)["status"];
  return orgScopedQueryOptions(scope.identity, {
    key: ["lab", "public-submissions", state],
    queryFn: async ({ signal }) =>
      unwrap(
        await scope.client.GET("/api/v1/public-counting/submissions/", {
          params: {
            query: {
              page: state.page,
              page_size: PUBLIC_PAGE_SIZE,
              ...(isStatus(status) ? { status } : {}),
            },
          },
          signal,
        }),
      ),
  });
}

export function publicSubmissionOptions(scope: LabScope, id: string) {
  return orgScopedQueryOptions(scope.identity, {
    key: ["lab", "public-submission", id],
    queryFn: async ({ signal }) =>
      unwrap(
        await scope.client.GET("/api/v1/public-counting/submissions/{id}/", {
          params: { path: { id } },
          signal,
        }),
      ),
  });
}

/** The review image is read through its own permission-checked route, never an attachment. */
export function publicSubmissionImageOptions(scope: LabScope, id: string) {
  return orgScopedQueryOptions(scope.identity, {
    key: ["lab", "public-submission-image", id],
    queryFn: async ({ signal }) =>
      unwrap(
        await scope.client.GET("/api/v1/public-counting/submissions/{id}/image/", {
          params: { path: { id } },
          parseAs: "blob",
          signal,
        }),
      ),
  });
}

export function publicSettingsOptions(scope: LabScope) {
  return orgScopedQueryOptions(scope.identity, {
    key: ["lab", "public-counting-settings"],
    queryFn: async ({ signal }) =>
      unwrap(await scope.client.GET("/api/v1/public-counting/settings/", { signal })),
  });
}

export function contributionLinksOptions(scope: LabScope, page: number) {
  return orgScopedQueryOptions(scope.identity, {
    key: ["lab", "contribution-links", page],
    queryFn: async ({ signal }) =>
      unwrap(
        await scope.client.GET("/api/v1/public-counting/links/", {
          params: { query: { page, page_size: PUBLIC_PAGE_SIZE } },
          signal,
        }),
      ),
  });
}

/** The full link a contributor opens: the token stays in the fragment, never in path or query. */
export function contributionUrl(organizationSlug: string, token: string): string {
  return `${window.location.origin}/contribute/${encodeURIComponent(organizationSlug)}#t=${token}`;
}
