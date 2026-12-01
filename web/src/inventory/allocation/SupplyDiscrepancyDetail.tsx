import { useTranslation } from "react-i18next";
import type { Schemas } from "@wolbachia/api-client";
import type { MessageKey } from "@wolbachia/i18n";
import { DetailPage } from "../../components/templates/DetailPage";
import { DescriptionGrid } from "../../components/templates/DescriptionGrid";
import { useFormatDateTime } from "../../format/use-format-date-time";
import { useBreadcrumbLabel } from "../../shell/breadcrumb-labels";
import { Card } from "../../ui/Card";
import { InlineNotice } from "../../ui/InlineNotice";
import { StatusPill } from "../../ui/StatusPill";

function reasonKey(value: unknown): MessageKey {
  const reason =
    typeof value === "object" && value !== null && "reason" in value ? value.reason : null;
  return reason === "receipt_unknown"
    ? "allocation.discrepancy.receiptUnknown"
    : "allocation.discrepancy.difference";
}

function useSupplyDiscrepancyFacts(record: Schemas["SupplyDiscrepancyRead"]) {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  return [
    { label: t("discrepancies.field.code"), value: record.code },
    { label: t("allocation.discrepancy.created"), value: format(record.created_at) },
    {
      label: t("allocation.discrepancy.closed"),
      value: record.closed_at ? format(record.closed_at) : null,
    },
  ];
}
export function SupplyDiscrepancyDetail({ record }: { record: Schemas["SupplyDiscrepancyRead"] }) {
  const { t } = useTranslation();
  const facts = useSupplyDiscrepancyFacts(record);
  useBreadcrumbLabel(`/inventory/discrepancies/${record.code}`, record.code);
  return (
    <DetailPage
      title={record.code}
      subtitle={t("allocation.discrepancy.subtitle")}
      status={
        <StatusPill tone={record.status === "open" ? "warning" : "success"}>
          {t(`discrepancies.status.${record.status}`)}
        </StatusPill>
      }
      back={{ label: t("allocation.discrepancy.back"), link: { to: "/inventory/reconciliations" } }}
    >
      <InlineNotice tone="info">{t("allocation.discrepancy.readOnly")}</InlineNotice>
      <Card title={t("discrepancies.page.title")}>
        <DescriptionGrid items={facts} />
        <ul className="m-0 mt-4 flex flex-col gap-2 pl-5 text-sm text-ink">
          {record.reasons.map((reason) => (
            <li key={reason.assignment_line_id}>{t(reasonKey(reason))}</li>
          ))}
        </ul>
      </Card>
    </DetailPage>
  );
}
