import { useFormatDateTime } from "../../format/use-format-date-time";
import { useTranslation } from "react-i18next";
import { nameOrDash } from "../../lookups/use-reference-names";
import { StatusBadge } from "@/components/kit/StatusBadge";
import type { DataTableColumn } from "../../data-table/table-types";
import { PEEK_PARAM } from "../../data-table/table-state";
import type { Relocation } from "./relocations-query";
import { relocationReasonLabel } from "./relocation-snapshot";
const POINT_COLUMN: DataTableColumn<Relocation> = {
  id: "ovitrap__sampling_point__code",
  headerKey: "relocations.workspace.point",
  cell: (row) => row.point_code,
  link: (row) => ({ to: ".", search: (previous) => ({ ...previous, [PEEK_PARAM]: row.code }) }),
};

export function useRelocationColumns(): DataTableColumn<Relocation>[] {
  const format = useFormatDateTime();
  const { i18n } = useTranslation();
  return [
    POINT_COLUMN,
    {
      id: "reason",
      headerKey: "relocations.workspace.reason",
      cell: (row) => relocationReasonLabel(row.reason_label, i18n.language) || row.reason_code,
    },
    {
      id: "author",
      headerKey: "relocations.workspace.author",
      cell: (row) => nameOrDash(row.created_by_name),
    },
    {
      id: "created_at",
      headerKey: "relocations.workspace.createdAt",
      cell: (row) => format(row.created_at),
    },
    {
      id: "status",
      headerKey: "relocations.workspace.status",
      cell: (row) => <StatusBadge domain="relocation" state={row.status} />,
    },
  ];
}
