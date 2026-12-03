import { useQuery } from "@tanstack/react-query";
import { useParams } from "@tanstack/react-router";
import { ApiError } from "@wolbachia/api-client";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { RecordPage } from "../../components/kit/RecordPage";
import { Section } from "../../components/kit/Section";
import { StatusBadge } from "../../components/kit/StatusBadge";
import { Steps } from "../../components/kit/Steps";
import { useBreadcrumbLabel } from "../../shell/breadcrumb-labels";
import { useCan } from "../../session/use-can";
import { NotFoundState } from "../../states/NotFoundState";
import { CardSkeleton } from "../../ui/CardSkeleton";
import { ErrorState } from "../../ui/ErrorState";
import { InlineNotice } from "../../ui/InlineNotice";
import { useLabScope } from "../use-lab-scope";
import { PCR_MANAGE, pcrDetailOptions } from "./pcr-api";
import type { PcrDetail } from "./pcr-api";
import { PcrFacts } from "./PcrFacts";
import { PcrRecordActions, isLive } from "./PcrRecordActions";
import type { PcrDialog } from "./PcrRecordActions";
import { PcrRecordDialogs } from "./PcrRecordDialogs";
import { PcrReport } from "./PcrReport";
import { PcrSamples } from "./PcrSamples";
import { PcrTimeline } from "./PcrTimeline";
import { FLOW, statusKey, targetKey } from "./pcr-status";

function isHidden(error: unknown) {
  return error instanceof ApiError && [403, 404].includes(error.status);
}

/** One PCR test by its human code; another organization's code reads as not found. */
export function PcrDetailPage() {
  const { code } = useParams({ strict: false });
  const { t } = useTranslation();
  const query = useQuery(pcrDetailOptions(useLabScope(), code ?? ""));
  useBreadcrumbLabel(`/lab/pcr/${code ?? ""}`, code);
  if (!code || query.data === null || isHidden(query.error)) return <NotFoundState />;
  if (query.data) return <PcrRecord batch={query.data} />;
  if (query.error)
    return (
      <ErrorState
        message={t("pcr.detail.loadFailed")}
        onRetry={() => {
          void query.refetch();
        }}
      />
    );
  return <CardSkeleton />;
}

function PcrProgress({ batch }: { batch: PcrDetail }) {
  const { t } = useTranslation();
  return (
    <Section title={t("pcr.detail.progress")}>
      <Steps
        label={t("pcr.detail.progress")}
        items={FLOW.map((status) => ({ id: status, title: t(statusKey(status)) }))}
        current={FLOW.indexOf(batch.status)}
      />
    </Section>
  );
}

function PcrNotices({ batch }: { batch: PcrDetail }) {
  const { t } = useTranslation();
  if (batch.status === "voided")
    return <InlineNotice tone="critical">{t("pcr.detail.voidedNotice")}</InlineNotice>;
  if (batch.status === "closed")
    return <InlineNotice tone="success">{t("pcr.detail.done")}</InlineNotice>;
  return null;
}

/** PCR test on the record template: progress, samples and report; facts and history on the rail. */
function PcrRecord({ batch }: { batch: PcrDetail }) {
  const { t } = useTranslation();
  const canManage = useCan()(PCR_MANAGE);
  const [dialog, setDialog] = useState<PcrDialog>(null);
  const targets = batch.targets.map((target) => t(targetKey(target))).join(" · ");
  const voidResult = (resultId: string) => {
    setDialog({ resultId });
  };
  return (
    <RecordPage
      code={batch.code}
      kind={t("discovery.typeOne.pcr")}
      status={<StatusBadge domain="pcrBatch" state={batch.status} />}
      subtitle={`${batch.external_lab.name} · ${targets}`}
      actions={<PcrRecordActions batch={batch} onDialog={setDialog} />}
      notices={<PcrNotices batch={batch} />}
      rail={<PcrFacts batch={batch} />}
      history={<PcrTimeline batch={batch} />}
    >
      <PcrProgress batch={batch} />
      <PcrSamples batch={batch} onVoid={canManage && isLive(batch) ? voidResult : undefined} />
      <PcrReport batch={batch} canManage={canManage} />
      <PcrRecordDialogs batch={batch} dialog={dialog} onDialog={setDialog} />
    </RecordPage>
  );
}
