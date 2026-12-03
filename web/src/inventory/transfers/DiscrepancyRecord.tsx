import { StatusBadge } from "@/components/kit/StatusBadge";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { CardSkeleton } from "../../ui/CardSkeleton";
import { ErrorState } from "../../ui/ErrorState";
import { NotFoundState } from "../../states/NotFoundState";
import { RecordPage } from "../../components/kit/RecordPage";
import { DiscrepancyFacts } from "./DiscrepancyFacts";
import { DiscrepancyHistory } from "./DiscrepancyHistory";
import { DiscrepancyResolveForm } from "./DiscrepancyResolveForm";
import { DiscrepancyCommandNotice } from "./DiscrepancyCommandNotice";
import { useDiscrepancyRecord } from "./discrepancy-use-record";
import { useBreadcrumbLabel } from "../../shell/breadcrumb-labels";
import { discrepancyFolio } from "./discrepancy-labels";
import { isDiscrepancyDenied } from "./discrepancy-query";
import type { Discrepancy } from "./discrepancy-query";

export function DiscrepancyRecord({ code }: { code: string }) {
  const { t } = useTranslation();
  const state = useDiscrepancyRecord(code);
  if (isDiscrepancyDenied(state.query.error)) return <NotFoundState />;
  if (state.query.isPending || state.query.isPlaceholderData) return <CardSkeleton />;
  if (state.query.isError)
    return (
      <ErrorState
        message={t("discrepancies.page.readError")}
        onRetry={() => {
          void state.refresh();
        }}
      />
    );
  if (!state.record) return <NotFoundState />;
  return <DiscrepancyDetail state={state} record={state.record} />;
}
/** The subtitle names the shipment and goes back to it. */
function TransferLink({ code }: { code: string }) {
  const { t } = useTranslation();
  return (
    <Link to="/inventory/transfers/$code" params={{ code }} className="text-action-strong">
      {t("discrepancies.record.subtitle", { transfer: code })}
    </Link>
  );
}
function DiscrepancyDetail({
  state,
  record,
}: {
  state: ReturnType<typeof useDiscrepancyRecord>;
  record: Discrepancy;
}) {
  const { t } = useTranslation();
  useBreadcrumbLabel(`/inventory/discrepancies/${record.code}`, discrepancyFolio(record.code));
  return (
    <RecordPage
      kind={t("discovery.typeOne.discrepancy")}
      code={discrepancyFolio(record.code)}
      status={<StatusBadge domain="discrepancy" state={record.status} />}
      subtitle={<TransferLink code={record.transfer.code} />}
      notices={<DiscrepancyCommandNotice state={state} />}
      history={<DiscrepancyHistory record={record} />}
    >
      {state.canClose && record.status === "open" && <DiscrepancyResolveForm state={state} />}
      <DiscrepancyFacts record={record} />
    </RecordPage>
  );
}
