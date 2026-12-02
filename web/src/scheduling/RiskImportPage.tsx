import { useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { CancelledError } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { FormFooter } from "../components/kit/FormFooter";
import { FormLayout } from "../components/kit/FormLayout";
import { FormSection } from "../components/kit/FormSection";
import { GuardedButton } from "../components/kit/GuardedButton";
import { PageHeader } from "../components/kit/PageHeader";
import { PageShell } from "../components/kit/PageShell";
import { FormSteps } from "../components/kit/FormSteps";
import { useDocumentTitle } from "../shell/use-document-title";
import { Button } from "../ui/Button";
import { InlineNotice } from "../ui/InlineNotice";
import { ConfirmApply } from "./ConfirmApply";
import { canApplyPreview, importStep } from "./import-steps";
import type { ImportStep } from "./import-steps";
import { RiskImportDone } from "./RiskImportDone";
import { useRiskImport } from "./use-risk-import";
import type { RiskImport } from "./use-risk-import";
import { failureKey } from "./use-scheduling-writes";
import { weekNumberOf } from "./week-dates";

const STEP_NAMES = [
  "scheduling.import.stepName1",
  "scheduling.import.stepName2",
  "scheduling.import.stepName3",
] as const;

function ImportSteps({ current }: { current: number }) {
  const { t } = useTranslation();
  return (
    <FormSteps items={STEP_NAMES.map((key) => ({ id: key, title: t(key) }))} current={current} />
  );
}

function ImportNotices({ flow }: { flow: RiskImport }) {
  const { t } = useTranslation();
  const failure = [flow.send.error, flow.apply.error].find(
    (error) => error && !(error instanceof CancelledError),
  );
  if (!flow.needsManualRetry && !failure) return null;
  return (
    <>
      {flow.needsManualRetry && (
        <InlineNotice tone="warning">{t("scheduling.import.manualRetry")}</InlineNotice>
      )}
      {Boolean(failure) && <InlineNotice tone="critical">{t(failureKey(failure))}</InlineNotice>}
    </>
  );
}

function ImportFooter({ step }: { step: ImportStep }) {
  const { t } = useTranslation();
  const blocked = step.blocked && t(step.blocked);
  return (
    <FormFooter status={blocked}>
      {step.back && (
        <Button variant="ghost" leadingIcon={<ArrowLeft aria-hidden="true" />} onClick={step.back}>
          {t("common.actions.back")}
        </Button>
      )}
      <GuardedButton type="submit" loading={step.isBusy} blockedReason={blocked || null}>
        {t(step.nextLabel)}
      </GuardedButton>
    </FormFooter>
  );
}

function useConfirm() {
  const [isOpen, setOpen] = useState(false);
  const returnFocus = useRef<HTMLElement | null>(null);
  const open = () => {
    returnFocus.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setOpen(true);
  };
  return { isOpen, setOpen, returnFocus, open };
}

function ConfirmImport({
  flow,
  confirm,
}: {
  flow: RiskImport;
  confirm: ReturnType<typeof useConfirm>;
}) {
  const { t } = useTranslation();
  return (
    <ConfirmApply
      open={confirm.isOpen}
      onOpenChange={confirm.setOpen}
      returnFocus={confirm.returnFocus}
      title={t("scheduling.import.confirmTitle", {
        week: weekNumberOf(flow.targetWeek, flow.convention),
      })}
      consequence={t("scheduling.import.confirmText", { count: flow.rows.length })}
      actionLabel={t("scheduling.import.apply")}
      onConfirm={() => {
        if (canApplyPreview(flow) && flow.preview && !flow.apply.isPending)
          flow.apply.mutate(flow.preview);
      }}
    />
  );
}

function submitStep(event: { preventDefault: () => void }, step: ImportStep) {
  event.preventDefault();
  if (!step.blocked && !step.isBusy) step.next();
}

/** W27 import as a wizard on the form template: source, file, and a preview before anything changes. */
export function RiskImportPage() {
  const { t } = useTranslation();
  const flow = useRiskImport();
  const confirm = useConfirm();
  const step = importStep(flow, confirm.open);
  useDocumentTitle(`${t(step.title)} · ${t("scheduling.import.title")}`);
  if (flow.isApplied) return <RiskImportDone count={flow.rows.length} week={flow.targetWeek} />;
  return (
    <PageShell>
      <PageHeader
        title={t("scheduling.import.title")}
        description={t("scheduling.import.subtitle")}
      />
      <FormLayout
        label={t("scheduling.import.title")}
        onSubmit={(event) => {
          submitStep(event, step);
        }}
        steps={<ImportSteps current={flow.step - 1} />}
        notices={<ImportNotices flow={flow} />}
        footer={<ImportFooter step={step} />}
      >
        <FormSection title={t(step.title)} description={t(step.hint)}>
          {step.content}
        </FormSection>
      </FormLayout>
      <ConfirmImport flow={flow} confirm={confirm} />
    </PageShell>
  );
}
