import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { CardTable } from "../../components/kit/CardTable";
import type { CardTableColumn } from "../../components/kit/CardTable";
import { Section } from "../../components/kit/Section";
import { useFormatDateTime } from "../../format/use-format-date-time";
import { EmptyValue } from "../../ui/EmptyValue";
import { InlineNotice } from "../../ui/InlineNotice";
import { Skeleton } from "../../ui/Skeleton";
import { useInventoryContext } from "../use-inventory-context";
import { lotPrintsOptions } from "./label-server";
import type { LabelReceipt } from "./label-server";
import { useReprintReasonLabel } from "./use-reprint-reason";

/** The catalog label, then the free text of "Other". */
const reasonText = (label: string, text: string) => (text === "" ? label : `${label}: ${text}`);

function useColumns(): CardTableColumn<LabelReceipt>[] {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  const reasonLabel = useReprintReasonLabel();
  return [
    { id: "when", header: t("labelFlow.history.when"), cell: (row) => format(row.created_at) },
    {
      id: "who",
      header: t("labelFlow.history.who"),
      cell: (row) => row.created_by_name ?? <EmptyValue />,
    },
    {
      id: "quantity",
      header: t("labelFlow.history.quantity"),
      align: "end",
      cell: (row) => row.quantity,
    },
    {
      id: "reason",
      header: t("labelFlow.history.reason"),
      cell: (row) =>
        row.reason === null
          ? t("labelFlow.history.first")
          : reasonText(reasonLabel(row.reason), row.reason_text),
    },
  ];
}

/** Print history of one lot: who printed, when, how many labels and why (for reprints). */
export function LotPrintHistory({ lotId }: { lotId: string }) {
  const { t } = useTranslation();
  const query = useQuery(lotPrintsOptions(useInventoryContext(), lotId));
  const columns = useColumns();
  return (
    <Section title={t("labelFlow.history.title")} inset="flush">
      {query.isPending && <Skeleton className="m-5 h-16" />}
      {query.isError && (
        <InlineNotice tone="critical">
          <p>{t("labelFlow.history.error")}</p>
        </InlineNotice>
      )}
      {query.data?.results.length === 0 && (
        <p className="m-0 p-5 text-label text-ink-2">{t("labelFlow.history.empty")}</p>
      )}
      {query.data !== undefined && query.data.results.length > 0 && (
        <CardTable
          label={t("labelFlow.history.table")}
          columns={columns}
          rows={query.data.results}
          rowKey={(row) => row.id}
        />
      )}
    </Section>
  );
}
