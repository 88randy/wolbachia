import { StatusBadge } from "@/components/kit/StatusBadge";
import { useTranslation } from "react-i18next";
import type { Schemas } from "@wolbachia/api-client";
import type { MessageKey } from "@wolbachia/i18n";
import { FactList } from "../../components/kit/FactList";
import { RecordPage } from "../../components/kit/RecordPage";
import { Section } from "../../components/kit/Section";
import { useFormatDateTime } from "../../format/use-format-date-time";
import { useBreadcrumbLabel } from "../../shell/breadcrumb-labels";
import { InlineNotice } from "../../ui/InlineNotice";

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
    { id: "created", label: t("allocation.discrepancy.created"), value: format(record.created_at) },
    {
      id: "closed",
      label: t("allocation.discrepancy.closed"),
      value: record.closed_at ? format(record.closed_at) : "—",
    },
  ];
}

/** A reconciliation (supply) discrepancy, read-only: what differs and when it opened/closed. */
export function SupplyDiscrepancyDetail({ record }: { record: Schemas["SupplyDiscrepancyRead"] }) {
  const { t } = useTranslation();
  const facts = useSupplyDiscrepancyFacts(record);
  useBreadcrumbLabel(`/inventory/discrepancies/${record.code}`, record.code);
  return (
    <RecordPage
      kind={t("discovery.typeOne.discrepancy")}
      code={record.code}
      subtitle={t("allocation.discrepancy.subtitle")}
      status={<StatusBadge domain="discrepancy" state={record.status} />}
      notices={<InlineNotice tone="info">{t("allocation.discrepancy.readOnly")}</InlineNotice>}
      rail={
        <Section title={t("kit.record.summary")}>
          <FactList facts={facts} />
        </Section>
      }
    >
      <Section title={t("allocation.reconciliation.difference")}>
        <ul className="m-0 flex list-none flex-col gap-2 p-0 text-label text-ink">
          {record.reasons.map((reason) => (
            <li key={reason.assignment_line_id}>{t(reasonKey(reason))}</li>
          ))}
        </ul>
      </Section>
    </RecordPage>
  );
}
