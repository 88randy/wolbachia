import { ArrowLeft, ArrowRight, Download } from "lucide-react";
import type { SubmitEvent } from "react";
import { useTranslation } from "react-i18next";
import { FormFooter } from "../../components/kit/FormFooter";
import { FormLayout } from "../../components/kit/FormLayout";
import { FormSteps } from "../../components/kit/FormSteps";
import { PageHeader } from "../../components/kit/PageHeader";
import { PageShell } from "../../components/kit/PageShell";
import { useCan } from "../../session/use-can";
import { useDocumentTitle } from "../../shell/use-document-title";
import { Button } from "../../ui/Button";
import { InlineNotice } from "../../ui/InlineNotice";
import { ExportHistory } from "./ExportHistory";
import { ExportJobPanel } from "./ExportJobPanel";
import { ExportStep } from "./ExportStep";
import { EXPORT_STEPS, useExportWizard } from "./use-export-wizard";
import type { ExportWizard } from "./use-export-wizard";

const FAILURE_KEYS = {
  tooMany: "regulatory.exports.tooMany",
  invalid: "regulatory.exports.invalidRange",
  generic: "regulatory.common.failed",
} as const;

function useStatusLine(wizard: ExportWizard) {
  const { t } = useTranslation();
  if (wizard.status.kind === "pending") return t("regulatory.exports.pending");
  if (wizard.status.kind === "done") return t("regulatory.exports.done");
  return wizard.step >= 2 && !wizard.hasDates ? t("regulatory.exports.needDates") : undefined;
}

function ExportFooter({ wizard }: { wizard: ExportWizard }) {
  const { t } = useTranslation();
  const canRun = useCan()("export.run");
  const isLast = wizard.step === EXPORT_STEPS;
  const isBlocked = (wizard.step === 2 && !wizard.hasDates) || (isLast && !canRun);
  return (
    <FormFooter status={<span role="status">{useStatusLine(wizard)}</span>}>
      {wizard.step > 1 && (
        <Button
          variant="ghost"
          leadingIcon={<ArrowLeft aria-hidden="true" />}
          onClick={wizard.back}
        >
          {t("common.actions.back")}
        </Button>
      )}
      <Button
        type="submit"
        loading={wizard.status.kind === "pending"}
        aria-disabled={isBlocked || undefined}
        leadingIcon={isLast ? <Download aria-hidden="true" /> : undefined}
      >
        {t(isLast ? "regulatory.exports.download" : "common.actions.next")}
        {!isLast && <ArrowRight aria-hidden="true" />}
      </Button>
    </FormFooter>
  );
}

function ExportForm({ wizard }: { wizard: ExportWizard }) {
  const { t } = useTranslation();
  const { status } = wizard;
  const steps = [
    { id: "dataset", title: t("regulatory.exports.dataset") },
    { id: "period", title: t("regulatory.exports.dates") },
    { id: "recipient", title: t("regulatory.exports.download") },
  ];
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (event.target === event.currentTarget) wizard.next();
  };
  return (
    <FormLayout
      label={t("regulatory.exports.title")}
      steps={<FormSteps items={steps} current={wizard.step - 1} />}
      notices={
        status.kind === "failed" ? (
          <InlineNotice tone="critical">{t(FAILURE_KEYS[status.reason])}</InlineNotice>
        ) : status.kind === "job" ? (
          <ExportJobPanel key={status.jobId} jobId={status.jobId} onRetry={wizard.retry} />
        ) : undefined
      }
      footer={<ExportFooter wizard={wizard} />}
      onSubmit={submit}
    >
      <ExportStep wizard={wizard} />
    </FormLayout>
  );
}

/** W57: a three-step wizard (data, period, recipient), then the recent downloads. */
export function ExportsPage() {
  const { t } = useTranslation();
  const can = useCan();
  useDocumentTitle(t("regulatory.exports.title"));
  const wizard = useExportWizard();
  return (
    <PageShell>
      <PageHeader
        title={t("regulatory.exports.title")}
        description={t("regulatory.exports.description")}
      />
      <ExportForm wizard={wizard} />
      {can("access_log.read") && <ExportHistory />}
    </PageShell>
  );
}
