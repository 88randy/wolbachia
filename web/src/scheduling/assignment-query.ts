import { unwrap } from "@wolbachia/api-client";
import type { ApiClient, operations, Schemas } from "@wolbachia/api-client";
import { centerIdentity, centerQuery } from "../centers/center-filter";
import { orgScopedQueryOptions } from "../session/org-scoped-query";
import type { SessionIdentity } from "../session/org-scoped-query";
import type { TableState } from "../data-table/table-types";
import { ASSIGNMENT_PAGE_SIZE } from "./assignment-table";

type Params = NonNullable<operations["quadrant_assignments_list"]["parameters"]["query"]>;

function assignmentParams(identity: SessionIdentity, state: TableState): Params {
  const sort = state.sort;
  const ordering = sort ? `${sort.direction === "desc" ? "-" : ""}${sort.id}` : "code";
  return {
    ...centerQuery(identity, state.filters["center"]),
    page: state.page,
    page_size: ASSIGNMENT_PAGE_SIZE,
    ordering: ordering as Params["ordering"],
    ...(state.filters["courier"] ? { courier: state.filters["courier"] } : {}),
    ...(state.filters["quadrant"] ? { quadrant: state.filters["quadrant"] } : {}),
    ...(state.filters["code"] ? { code: state.filters["code"] } : {}),
  };
}

/** One server-owned board page; the effective center also isolates its placeholder. */
export function assignmentBoardOptions(
  client: ApiClient,
  identity: SessionIdentity,
  state: TableState,
) {
  const params = assignmentParams(identity, state);
  return orgScopedQueryOptions(centerIdentity(identity, state.filters["center"]), {
    key: ["assignments", "list", params],
    queryFn: async ({ signal }) =>
      unwrap(
        await client.GET("/api/v1/quadrant-assignments/", { params: { query: params }, signal }),
      ),
  });
}

/** Unassigned is resolved by moving; unknown blockers need an authoritative refresh. */
export function isAssignmentBlocked(row: Schemas["Assignment"]): boolean {
  return row.blockers.some((blocker) => blocker.code !== "unassigned");
}
