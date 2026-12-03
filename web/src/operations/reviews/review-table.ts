import type { TableQueryConfig, TableState } from "../../data-table/table-types";
import { REVIEW_PAGE_SIZE } from "./review-query";
import type { ReviewQuery } from "./review-query";

export const REVIEW_TABLE: TableQueryConfig = {
  paging: "page",
  pageSize: REVIEW_PAGE_SIZE,
  supportsVoided: false,
  sortableIds: ["created_at", "event_type", "kind", "code"],
  defaultOrdering: "-created_at",
  limitationsKey: "reviews.workspace.listHint",
  filters: [
    {
      kind: "select",
      key: "decision_state",
      labelKey: "reviews.workspace.decision",
      defaultValue: "pending",
      options: [
        { value: "pending", labelKey: "reviews.workspace.pending" },
        { value: "accepted", labelKey: "reviews.workspace.accepted" },
        { value: "voided", labelKey: "status.label.voided" },
        { value: "all", labelKey: "reviews.workspace.all" },
      ],
    },
    {
      kind: "select",
      key: "kind",
      labelKey: "reviews.workspace.ingest",
      options: [
        { value: "in_review", labelKey: "reviews.workspace.inReview" },
        { value: "rejected", labelKey: "reviews.workspace.rejected" },
      ],
    },
    { kind: "text", key: "search", labelKey: "reviews.workspace.search", maxLength: 200 },
  ],
};

/** Decided items leave the queue by default; "all" sends no decision filter. */
export function reviewTableQuery(state: TableState): ReviewQuery {
  const decision = state.filters["decision_state"] ?? "pending";
  return {
    decision_state: decision === "all" ? undefined : (decision as ReviewQuery["decision_state"]),
    page: state.page,
    page_size: REVIEW_PAGE_SIZE,
    kind: state.filters["kind"] as ReviewQuery["kind"],
    code: state.filters["code"],
    search: state.filters["search"],
    ordering: state.sort
      ? `${state.sort.direction === "desc" ? "-" : ""}${state.sort.id}`
      : undefined,
  };
}
