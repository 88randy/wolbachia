import { QuickFilter } from "../data-table/QuickFilter";
import type { SelectFilter, TableState } from "../data-table/table-types";
import type { ReceptionView } from "./reception-table";
import { useReceptionCounts } from "./use-reception-counts";

interface ReceptionViewSelectProps {
  view: ReceptionView;
  canRead: boolean;
  state: TableState;
  onChange: (value: string) => void;
}

function viewFilter(canRead: boolean): SelectFilter {
  return {
    kind: "select",
    key: "view",
    labelKey: "labReception.filters.status",
    presentation: "segmented",
    defaultValue: "received",
    options: [
      { value: "received", labelKey: "labReception.table.received" },
      { value: "noPaddle", labelKey: "labReception.table.noPaddle" },
      ...(canRead ? [{ value: "expected", labelKey: "labReception.table.expected" } as const] : []),
      { value: "discrepancies", labelKey: "labReception.table.discrepancies" },
    ],
  };
}

/**
 * The list's saved views as status tabs, with the server totals of "received" and "expected"
 * (same filters as the list); what the totals mean is said once, in the page purpose's (i).
 */
export function ReceptionViewSelect({ view, canRead, state, onChange }: ReceptionViewSelectProps) {
  const counts = useReceptionCounts(state, canRead);
  return (
    <QuickFilter
      filter={viewFilter(canRead)}
      value={view}
      counts={counts}
      onChange={(next) => {
        onChange(next ?? "received");
      }}
    />
  );
}
