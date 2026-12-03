import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { NumberCell } from "@/components/kit/NumberCell";
import { StatusBadge } from "@/components/kit/StatusBadge";
import type { DataTableColumn } from "../../data-table/table-types";
import { useFormatDate } from "../../format/use-formatters";
import { EmptyValue } from "../../ui/EmptyValue";
import type { PcrRow } from "./pcr-api";
import { targetKey } from "./pcr-status";

const CODE_COLUMN: DataTableColumn<PcrRow> = {
  id: "code",
  headerKey: "pcr.col.code",
  cell: (row) => (
    <Link
      to="/lab/pcr/$code"
      params={{ code: row.code }}
      className="font-mono font-semibold text-action hover:underline"
    >
      {row.code}
    </Link>
  ),
};

/** The samples of a test are listed on its record page. */
const SAMPLES_COLUMN: DataTableColumn<PcrRow> = {
  id: "samples",
  headerKey: "pcr.col.samples",
  align: "end",
  cell: (row) => (
    <NumberCell
      value={row.sample_count}
      link={{ to: "/lab/pcr/$code", params: { code: row.code } }}
      filter={row.code}
    />
  ),
};

function useWhatColumns(): DataTableColumn<PcrRow>[] {
  const { t } = useTranslation();
  return [
    CODE_COLUMN,
    { id: "lab", headerKey: "pcr.col.lab", cell: (row) => row.external_lab_name },
    SAMPLES_COLUMN,
    {
      id: "targets",
      headerKey: "pcr.col.targets",
      cell: (row) => row.targets.map((target) => t(targetKey(target))).join(" · "),
    },
  ];
}

/** PCR list columns: code (opens the record), lab, samples, targets, status, shipping date. */
export function usePcrColumns(): DataTableColumn<PcrRow>[] {
  const formatDate = useFormatDate();
  return [
    ...useWhatColumns(),
    {
      id: "status",
      headerKey: "pcr.col.status",
      cell: (row) => <StatusBadge domain="pcrBatch" state={row.status} />,
    },
    {
      id: "shipped_at",
      headerKey: "pcr.col.shippedAt",
      cell: (row) =>
        row.shipped_at ? (
          <time dateTime={row.shipped_at}>{formatDate(row.shipped_at)}</time>
        ) : (
          <EmptyValue />
        ),
    },
  ];
}
