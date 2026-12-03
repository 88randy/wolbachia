import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { CardTable } from "../../components/kit/CardTable";
import type { CardTableColumn } from "../../components/kit/CardTable";
import { Section } from "../../components/kit/Section";
import type { TableState } from "../../data-table/table-types";
import { useFormatCalendarDate, useFormatNumber } from "../../format/use-formatters";
import { useFormatDateTime } from "../../format/use-format-date-time";
import { EmptyState } from "../../ui/EmptyState";
import { receiptOptions } from "../reg-queries";
import type { ExportReceiptRow } from "../reg-queries";
import { useRegScope } from "../use-reg-list";

const LATEST = 5;
const FIRST_PAGE: TableState = {
  page: 1,
  cursor: null,
  sort: null,
  isSortExplicit: false,
  filters: {},
  includeVoided: false,
};

function usePeriodColumns(): CardTableColumn<ExportReceiptRow>[] {
  const { t } = useTranslation();
  const formatDay = useFormatCalendarDate();
  const formatNumber = useFormatNumber();
  return [
    {
      id: "period",
      header: t("regulatory.access.col.period"),
      priority: "low",
      cell: (row) => `${formatDay(row.date_from)} – ${formatDay(row.date_to)}`,
    },
    {
      id: "rows",
      header: t("regulatory.access.col.rows"),
      align: "end",
      cell: (row) => formatNumber(row.row_count),
    },
  ];
}

function useHistoryColumns(): CardTableColumn<ExportReceiptRow>[] {
  const { t } = useTranslation();
  const formatDateTime = useFormatDateTime();
  return [
    {
      id: "when",
      header: t("regulatory.access.col.when"),
      fit: "nowrap",
      cell: (row) => formatDateTime(row.created_at),
    },
    {
      id: "who",
      header: t("regulatory.access.col.who"),
      cell: (row) => row.actor_name ?? t("regulatory.access.system"),
    },
    {
      id: "dataset",
      header: t("regulatory.access.col.dataset"),
      cell: (row) => t(`regulatory.exports.dataset.${row.dataset as "releases"}`),
    },
    ...usePeriodColumns(),
  ];
}

function AllReceiptsLink() {
  const { t } = useTranslation();
  return (
    <Link
      to="/regulatory/access-log/export-receipts"
      className="text-label font-semibold text-action hover:underline"
    >
      {t("regulatory.exports.allReceipts")}
    </Link>
  );
}

/** The latest downloads (who, what, which period), never the rows themselves; all in W60. */
export function ExportHistory() {
  const { t } = useTranslation();
  const scope = useRegScope();
  const query = useQuery({
    ...receiptOptions(scope, FIRST_PAGE),
    enabled: scope.identity.isSettled,
  });
  const rows = (query.data?.results ?? []).slice(0, LATEST);
  const columns = useHistoryColumns();
  return (
    <Section title={t("regulatory.exports.history")} inset="flush" actions={<AllReceiptsLink />}>
      {rows.length === 0 ? (
        <EmptyState kind="noData" message={t("regulatory.exports.historyEmpty")} />
      ) : (
        <CardTable
          label={t("regulatory.exports.history")}
          columns={columns}
          rows={rows}
          rowKey={(row) => row.id}
        />
      )}
    </Section>
  );
}
