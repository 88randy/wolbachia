import { useTranslation } from "react-i18next";
import { StatusBadge } from "../../components/kit/StatusBadge";
import type { DataTableColumn } from "../../data-table/table-types";
import { useFormatCalendarDate } from "../../format/use-formatters";
import type { ArcoRow } from "../reg-queries";
import { ArcoDeadline } from "./ArcoDeadline";

/** The requester reference, with the resolution note as a muted second line. */
function Requester({ row }: { row: ArcoRow }) {
  const { t } = useTranslation();
  return (
    <span className="flex flex-col">
      <strong>{row.requester_reference}</strong>
      {row.resolution_note && (
        <span className="text-caption text-ink-2">
          {t("regulatory.arco.resolutionNote", { note: row.resolution_note })}
        </span>
      )}
    </span>
  );
}

/** The due date and how many days remain, on one line. */
function Due({ row }: { row: ArcoRow }) {
  const formatDay = useFormatCalendarDate();
  return (
    <span className="flex flex-wrap items-center gap-2 whitespace-nowrap">
      <span>{formatDay(row.due_on)}</span>
      <ArcoDeadline remainingDays={row.remaining_days} />
    </span>
  );
}

function useOwnerColumns(): DataTableColumn<ArcoRow>[] {
  const { t } = useTranslation();
  return [
    {
      id: "owner",
      headerKey: "regulatory.arco.col.owner",
      cell: (row) => row.owner_name ?? t("regulatory.arco.noOwner"),
    },
    {
      id: "status",
      headerKey: "regulatory.arco.col.status",
      cell: (row) => <StatusBadge domain="arcoRequest" state={row.status} />,
    },
  ];
}

/** W58 columns: type, requester, received, due (with days left), owner and status. */
export function useArcoColumns(): DataTableColumn<ArcoRow>[] {
  const { t } = useTranslation();
  const formatDay = useFormatCalendarDate();
  return [
    {
      id: "type",
      headerKey: "regulatory.arco.col.type",
      cell: (row) => t(`regulatory.arco.type.${row.request_type as "access"}`),
    },
    {
      id: "requester",
      headerKey: "regulatory.arco.col.requester",
      cell: (row) => <Requester row={row} />,
    },
    {
      id: "received",
      headerKey: "regulatory.arco.col.received",
      cell: (row) => formatDay(row.received_on),
    },
    { id: "due", headerKey: "regulatory.arco.col.due", cell: (row) => <Due row={row} /> },
    ...useOwnerColumns(),
  ];
}
