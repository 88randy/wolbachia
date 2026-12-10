/* eslint-disable max-lines-per-function -- declarative table columns and their presentational cells. */
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { StatusBadge } from "@/components/kit/StatusBadge";
import { DataTable } from "../data-table/DataTable";
import { pageTableData } from "../data-table/table-data";
import type { DataTableColumn } from "../data-table/table-types";
import { useTableUrlState } from "../data-table/use-table-url-state";
import { useFormatDateTime } from "../format/use-format-date-time";
import { useFormatNumber } from "../format/use-formatters";
import { Button } from "../ui/Button";
import type { LabScope } from "./lab-query";
import {
  PUBLIC_PAGE_SIZE,
  PUBLIC_SUBMISSION_TABLE,
  publicSubmissionsOptions,
  type PublicSubmissionRow,
} from "./public-counting-query";

function useColumns(onOpen: (id: string) => void): DataTableColumn<PublicSubmissionRow>[] {
  const { t } = useTranslation();
  const formatDateTime = useFormatDateTime();
  const formatNumber = useFormatNumber();
  return [
    {
      id: "reference",
      headerKey: "publicCounting.list.reference",
      cell: (row) => <span className="font-mono">{row.reference}</span>,
    },
    { id: "link", headerKey: "publicCounting.list.link", cell: (row) => row.link_code },
    {
      id: "marks",
      headerKey: "publicCounting.list.marks",
      cell: (row) => (
        <span className="block text-end tabular-nums">
          {formatNumber(row.box_count + row.point_count)}
        </span>
      ),
    },
    {
      id: "status",
      headerKey: "publicCounting.list.status",
      cell: (row) => <StatusBadge domain="publicCounting" state={row.status} />,
    },
    {
      id: "created_at",
      headerKey: "publicCounting.list.received",
      cell: (row) => <time dateTime={row.created_at}>{formatDateTime(row.created_at)}</time>,
    },
    {
      id: "open",
      headerKey: "publicCounting.list.open",
      cell: (row) => (
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            onOpen(row.id);
          }}
        >
          {t("publicCounting.list.open")}
        </Button>
      ),
    },
  ];
}

/** W75 review queue: server-paged, filtered by status in the query string. */
export function PublicSubmissionTable(props: { scope: LabScope; onOpen: (id: string) => void }) {
  const { t } = useTranslation();
  const controller = useTableUrlState(PUBLIC_SUBMISSION_TABLE);
  const query = useQuery(publicSubmissionsOptions(props.scope, controller.state));
  return (
    <DataTable
      density="compact"
      caption={t("publicCounting.list.title")}
      columns={useColumns(props.onOpen)}
      getRowId={(row) => row.id}
      controller={controller}
      data={pageTableData(query, controller.state.page, PUBLIC_PAGE_SIZE)}
    />
  );
}
