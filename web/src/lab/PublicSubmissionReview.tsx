import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { StatusBadge } from "@/components/kit/StatusBadge";
import { useFormatDateTime } from "../format/use-format-date-time";
import { CardSkeleton } from "../ui/CardSkeleton";
import { ErrorState } from "../ui/ErrorState";
import { SideSheet } from "../ui/SideSheet";
import { useVoidReasonLabel } from "../void";
import { AnnotationViewerSurface } from "./AnnotationViewerSurface";
import type { LabScope } from "./lab-query";
import { PublicDecisionForm } from "./PublicDecisionForm";
import { PUBLIC_REASON_LABELS, PUBLIC_STATUS_LABELS } from "./public-counting-labels";
import {
  publicSubmissionImageOptions,
  publicSubmissionOptions,
  type PublicSubmissionDetail,
} from "./public-counting-query";
import { ReasonedVoidButton } from "./ReasonedVoidButton";
import { useBlobUrl } from "./use-blob-url";

type Decision = PublicSubmissionDetail["decisions"][number];

function Image({ scope, row }: { scope: LabScope; row: PublicSubmissionDetail }) {
  const query = useQuery(publicSubmissionImageOptions(scope, row.id));
  const url = useBlobUrl(query.data);
  if (query.isPending) return <CardSkeleton />;
  if (!url) return <ErrorState onRetry={() => void query.refetch()} />;
  return <AnnotationViewerSurface annotation={row} url={url} />;
}

/** A voided decision stays visible, struck through, with its void reason. */
function DecisionItem({ decision }: { decision: Decision }) {
  const { t } = useTranslation();
  const formatDateTime = useFormatDateTime();
  const labelOf = useVoidReasonLabel();
  const voided = decision.void;
  return (
    <li className={voided ? "text-ink-2" : undefined}>
      <span className={voided ? "line-through" : undefined}>
        {t(PUBLIC_STATUS_LABELS[decision.outcome])} ·{" "}
        {t(PUBLIC_REASON_LABELS[decision.reason_code])}
        {decision.reason && ` · ${decision.reason}`} · {formatDateTime(decision.created_at)}
      </span>
      {voided && (
        <span className="ms-2">
          {t("publicCounting.review.voidedBadge")}: {labelOf(voided.reason_code)}
          {voided.reason && ` · ${voided.reason}`}
        </span>
      )}
    </li>
  );
}

function History({ row }: { row: PublicSubmissionDetail }) {
  const { t } = useTranslation();
  if (row.decisions.length === 0) return null;
  return (
    <section className="flex flex-col gap-2">
      <h3 className="m-0 text-sm font-semibold">{t("publicCounting.review.history")}</h3>
      <ol className="m-0 flex list-none flex-col gap-2 p-0 text-label">
        {row.decisions.map((decision) => (
          <DecisionItem key={decision.revision} decision={decision} />
        ))}
      </ol>
    </section>
  );
}

function Decide({ scope, row }: { scope: LabScope; row: PublicSubmissionDetail }) {
  const { t } = useTranslation();
  if (row.status === "pending_review")
    return <PublicDecisionForm key={row.revision} scope={scope} row={row} />;
  return (
    <div>
      <ReasonedVoidButton
        label={t("publicCounting.review.void")}
        record={row.reference}
        consequence={t("publicCounting.review.voided")}
        post={(choice) =>
          scope.client.POST("/api/v1/public-counting/submissions/{id}/decision/void/", {
            params: { path: { id: row.id } },
            body: {
              reason_code: choice.reasonCode,
              reason: choice.reason,
              expected_revision: row.revision,
            },
          })
        }
      />
    </div>
  );
}

function Body({ scope, id }: { scope: LabScope; id: string }) {
  const { t } = useTranslation();
  const query = useQuery(publicSubmissionOptions(scope, id));
  if (query.isPending) return <CardSkeleton />;
  if (!query.data) return <ErrorState onRetry={() => void query.refetch()} />;
  const row = query.data;
  return (
    <div className="flex flex-col gap-4">
      <h3 className="m-0 text-sm font-semibold">
        {t("publicCounting.review.title", { reference: row.reference })}
      </h3>
      <div className="flex flex-wrap items-center gap-3 text-label text-ink-2">
        <StatusBadge domain="publicCounting" state={row.status} />
        <span>{row.link_code}</span>
        <span>{t("publicCounting.review.licence", { version: row.licence_version })}</span>
      </div>
      <Image scope={scope} row={row} />
      <Decide scope={scope} row={row} />
      <History row={row} />
    </div>
  );
}

/** W75 detail: the photo with its marks, the decision and its append-only history. */
export function PublicSubmissionReview(props: {
  scope: LabScope;
  id: string | undefined;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <SideSheet
      trigger={null}
      open={props.id !== undefined}
      onOpenChange={(isOpen) => {
        if (!isOpen) props.onClose();
      }}
      title={t("publicCounting.page.title")}
      description={t("publicCounting.page.description")}
    >
      {props.id !== undefined && <Body scope={props.scope} id={props.id} />}
    </SideSheet>
  );
}
