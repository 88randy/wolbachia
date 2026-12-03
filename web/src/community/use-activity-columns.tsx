import { Link } from "@tanstack/react-router";
import { StatusBadge } from "../components/kit/StatusBadge";
import { usePeek } from "../components/kit/use-peek";
import { useCenterColumns } from "../data-table/center-column";
import type { DataTableColumn } from "../data-table/table-types";
import { useFormatCalendarDate, useFormatNumber } from "../format/use-formatters";
import { useLanguage } from "../i18n/use-language";
import { typeLabel } from "./activity-labels";
import type { CommunityActivity } from "./community-query";

type Column = DataTableColumn<CommunityActivity>;

/** The folio opens the activity's quick view (activities have no page of their own). */
function CodeLink({ code }: { code: string }) {
  const peek = usePeek();
  return (
    <Link
      {...peek.linkFor(code)}
      className="font-mono font-semibold whitespace-nowrap text-action hover:underline"
    >
      {code}
    </Link>
  );
}

const RECORD: Column[] = [
  { id: "agreements", headerKey: "community.column.agreements", cell: (r) => r.agreements },
  {
    id: "incident",
    headerKey: "community.column.incident",
    cell: (r) => r.incident?.code ?? "",
    link: (r) =>
      r.incident === null
        ? undefined
        : { to: "/incidents/$code", params: { code: r.incident.code } },
  },
  {
    id: "status",
    headerKey: "community.column.status",
    cell: (r) => (
      <StatusBadge domain="communityActivity" state={r.is_voided ? "voided" : "active"} />
    ),
  },
];

function useWhatColumns(): Column[] {
  const { language } = useLanguage();
  const formatCalendarDate = useFormatCalendarDate();
  const formatNumber = useFormatNumber();
  return [
    {
      id: "activity_date",
      headerKey: "community.column.date",
      cell: (r) => <span className="whitespace-nowrap">{formatCalendarDate(r.activity_date)}</span>,
    },
    { id: "code", headerKey: "community.column.code", cell: (r) => <CodeLink code={r.code} /> },
    {
      id: "type",
      headerKey: "community.column.type",
      cell: (r) => typeLabel(r.type_snapshot, language),
    },
    {
      id: "zone",
      headerKey: "community.column.zone",
      cell: (r) => <span className="whitespace-nowrap">{r.zone_code}</span>,
    },
    {
      id: "attendance",
      headerKey: "community.column.attendance",
      align: "end",
      cell: (r) => formatNumber(r.attendance),
    },
  ];
}

/**
 * Columns of W52. Neighbor names and phones never exist in the record, so none can show.
 * Attendance is a head count of the activity, not records with a list behind it.
 */
export function useActivityColumns(): readonly Column[] {
  return useCenterColumns([...useWhatColumns(), ...RECORD], (r) => r.center_id, { after: "code" });
}
