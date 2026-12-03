import { useTranslation } from "react-i18next";
import { DataTable } from "../../data-table/DataTable";
import { FilterBar } from "../../data-table/FilterBar";
import type { DataTableColumn } from "../../data-table/table-types";
import { useFormatDateTime } from "../../format/use-format-date-time";
import { useFormatCalendarDate, useFormatNumber } from "../../format/use-formatters";
import { RECEIPT_TABLE, receiptOptions } from "../reg-queries";
import type { ExportReceiptRow } from "../reg-queries";
import { useRegList } from "../use-reg-list";

type Column = DataTableColumn<ExportReceiptRow>;

/** Recipient, then the row counts of the file: measures of the archive, not records with a list behind them. */
function useCountColumns(): Column[] {
  const { t } = useTranslation();
  const formatNumber = useFormatNumber();
  return [
    {
      id: "recipient",
      headerKey: "regulatory.access.col.recipient",
      cell: (row) => row.recipient_institution || t("regulatory.common.none"),
    },
    {
      id: "rows",
      headerKey: "regulatory.access.col.rows",
      align: "end",
      cell: (row) => formatNumber(row.row_count),
    },
    {
      id: "rfc",
      headerKey: "regulatory.access.col.rfc",
      align: "end",
      cell: (row) => formatNumber(row.rfc_rows_released),
    },
  ];
}

function useReceiptColumns(): Column[] {
  const { t } = useTranslation();
  const formatDateTime = useFormatDateTime();
  const formatDay = useFormatCalendarDate();
  return [
    {
      id: "when",
      headerKey: "regulatory.access.col.when",
      cell: (row) => formatDateTime(row.created_at),
    },
    {
      id: "who",
      headerKey: "regulatory.access.col.who",
      cell: (row) => row.actor_name ?? t("regulatory.access.system"),
    },
    {
      id: "dataset",
      headerKey: "regulatory.access.col.dataset",
      cell: (row) => t(`regulatory.exports.dataset.${row.dataset as "releases"}`),
    },
    {
      id: "period",
      headerKey: "regulatory.access.col.period",
      cell: (row) => `${formatDay(row.date_from)} – ${formatDay(row.date_to)}`,
    },
    ...useCountColumns(),
  ];
}

/** W60, export receipts: who downloaded which official export and for which period. */
export function ReceiptsTab() {
  const { t } = useTranslation();
  const { controller, data } = useRegList(RECEIPT_TABLE, receiptOptions);
  return (
    <>
      <FilterBar controller={controller} />
      <DataTable
        density="compact"
        caption={t("regulatory.access.tab.exports")}
        columns={useReceiptColumns()}
        getRowId={(row) => row.id}
        controller={controller}
        data={data}
      />
    </>
  );
}
