import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { useTranslation } from "react-i18next";
import { FormFooter } from "../../components/kit/FormFooter";
import { FormLayout } from "../../components/kit/FormLayout";
import { FormSteps } from "../../components/kit/FormSteps";
import { PageHeader } from "../../components/kit/PageHeader";
import { PageShell } from "../../components/kit/PageShell";
import { useDocumentTitle } from "../../shell/use-document-title";
import { Button } from "../../ui/Button";
import { InlineNotice } from "../../ui/InlineNotice";
import { PcrLabStep } from "./PcrLabStep";
import { PcrReviewStep } from "./PcrReviewStep";
import { PcrSampleStep } from "./PcrSampleStep";
import { PCR_STEPS, usePcrWizard } from "./use-pcr-wizard";
import type { PcrWizard } from "./use-pcr-wizard";

function StepBody({ wizard }: { wizard: PcrWizard }) {
  if (wizard.step === 1) return <PcrLabStep wizard={wizard} />;
  if (wizard.step === 2) return <PcrSampleStep wizard={wizard} />;
  return <PcrReviewStep wizard={wizard} />;
}

function WizardFooter({ wizard }: { wizard: PcrWizard }) {
  const { t } = useTranslation();
  const isLast = wizard.step === PCR_STEPS;
  return (
    <FormFooter status={t("pcr.wizard.selected", { count: wizard.draft.selected.size })}>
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
        loading={wizard.isCreating}
        leadingIcon={isLast ? <Check aria-hidden="true" /> : undefined}
      >
        {t(isLast ? "pcr.wizard.create" : "common.actions.next")}
        {!isLast && <ArrowRight aria-hidden="true" />}
      </Button>
    </FormFooter>
  );
}

/** "Nueva prueba" as a wizard on the form template: step header, one section, sticky footer. */
export function PcrNewPage() {
  const { t } = useTranslation();
  const wizard = usePcrWizard();
  const title = t("pcr.wizard.title");
  useDocumentTitle(title);
  const steps = [
    { id: "lab", title: t("pcr.wizard.summaryLab") },
    { id: "samples", title: t("pcr.wizard.summarySamples") },
    { id: "review", title: t("pcr.wizard.create") },
  ];
  return (
    <PageShell>
      <PageHeader title={title} />
      <FormLayout
        label={title}
        steps={<FormSteps items={steps} current={wizard.step - 1} />}
        notices={wizard.problem && <InlineNotice tone="critical">{wizard.problem}</InlineNotice>}
        footer={<WizardFooter wizard={wizard} />}
        onSubmit={(event) => {
          event.preventDefault();
          // The "Agregar laboratorio" dialog is portalled, but its submit still bubbles here.
          if (event.target === event.currentTarget) wizard.next();
        }}
      >
        <StepBody wizard={wizard} />
      </FormLayout>
    </PageShell>
  );
}
