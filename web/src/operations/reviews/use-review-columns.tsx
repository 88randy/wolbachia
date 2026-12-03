import { useTranslation } from "react-i18next";
import { useFormatDateTime } from "../../format/use-format-date-time";
import type { DataTableColumn } from "../../data-table/table-types";
import { PEEK_PARAM } from "../../data-table/table-state";
import type { ReviewRow } from "./review-query";
import { StatusBadge } from "../../components/kit/StatusBadge";
import { reviewEventKey } from "./review-event-label";
import { useReviewReason } from "./use-review-reason";
import { useCouriers } from "../../scheduling/use-directories";
import { useEarlyCaptureSummary } from "./use-early-capture-summary";

/** The cause opens the item in the quick view; review items have no record page of their own. */
function causeColumn(
  reason: (code: string) => string,
  early: (row: ReviewRow) => string | null,
): DataTableColumn<ReviewRow> {
  return {
    id: "code",
    headerKey: "reviews.workspace.causeColumn",
    cell: (row) => {
      const detail = early(row);
      return (
        <span className="inline-block min-w-44">
          {reason(row.code)}
          {detail ? <span className="block text-caption text-ink-2">{detail}</span> : null}
        </span>
      );
    },
    link: (row) => ({ to: ".", search: (previous) => ({ ...previous, [PEEK_PARAM]: row.id }) }),
  };
}

/** Pending until a terminal decision, so decided items stay distinguishable in "all". */
const DECISION_COLUMN: DataTableColumn<ReviewRow> = {
  id: "decision_state",
  headerKey: "reviews.workspace.decision",
  cell: (row) => <StatusBadge domain="reviewDecision" state={row.decision_state} />,
};

export function useReviewColumns(): DataTableColumn<ReviewRow>[] {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  const courierName = useCouriers([]).nameOf;
  return [
    causeColumn(useReviewReason(), useEarlyCaptureSummary()),
    {
      id: "event_type",
      headerKey: "reviews.workspace.event",
      cell: (row) => t(reviewEventKey(row.event_type)),
    },
    {
      id: "kind",
      headerKey: "reviews.workspace.ingestColumn",
      cell: (row) => <StatusBadge domain="fieldEvent" state={row.kind} />,
    },
    DECISION_COLUMN,
    {
      id: "courier",
      headerKey: "reviews.workspace.courierName",
      cell: (row) => courierName(row.courier),
    },
    {
      id: "created_at",
      headerKey: "reviews.workspace.received",
      cell: (row) => format(row.created_at),
    },
  ];
}
