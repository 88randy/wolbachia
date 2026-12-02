import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import type { SubmitEvent } from "react";
import { useTranslation } from "react-i18next";
import { FormFooter } from "../../components/kit/FormFooter";
import { FormLayout } from "../../components/kit/FormLayout";
import { FormSection } from "../../components/kit/FormSection";
import { FormSteps } from "../../components/kit/FormSteps";
import { PageHeader } from "../../components/kit/PageHeader";
import { PageShell } from "../../components/kit/PageShell";
import { useDocumentTitle } from "../../shell/use-document-title";
import { Button } from "../../ui/Button";
import { InlineNotice } from "../../ui/InlineNotice";
import { StepAdmin } from "./StepAdmin";
import { StepCenters } from "./StepCenters";
import { StepData } from "./StepData";
import { StepRegion } from "./StepRegion";
import { StepReview } from "./StepReview";
import { WizardDone } from "./WizardDone";
import { useOrganizationWizard } from "./use-organization-wizard";
import type { OrganizationWizard } from "./use-organization-wizard";

const STEP_KEYS = ["data", "region", "centers", "admin", "review"] as const;

function StepBody({ wizard }: { wizard: OrganizationWizard }) {
  const props = {
    draft: wizard.draft,
    errors: wizard.errors,
    onChange: (patch: Partial<OrganizationWizard["draft"]>) => {
      wizard.setDraft((current) => ({ ...current, ...patch }));
      wizard.setErrors({});
    },
  };
  if (wizard.step === 1) return <StepData {...props} />;
  if (wizard.step === 2) return <StepRegion {...props} />;
  if (wizard.step === 3) return <StepCenters {...props} />;
  if (wizard.step === 4) return <StepAdmin {...props} />;
  const { serverError } = wizard;
  return (
    <StepReview
      draft={wizard.draft}
      onEdit={(target) => {
        wizard.create.reset();
        if (serverError) wizard.setErrors({ [serverError.field]: serverError.key });
        wizard.setStep(target);
      }}
    />
  );
}

function WizardFooter({ wizard }: { wizard: OrganizationWizard }) {
  const { t } = useTranslation();
  return (
    <FormFooter>
      {wizard.step > 1 && (
        <Button
          variant="ghost"
          leadingIcon={<ArrowLeft aria-hidden="true" />}
          onClick={() => {
            wizard.setErrors({});
            wizard.setStep(wizard.step - 1);
          }}
        >
          {t("common.actions.back")}
        </Button>
      )}
      <Button
        type="submit"
        loading={wizard.isChecking || wizard.create.isBusy}
        leadingIcon={wizard.isLast ? <Check aria-hidden="true" /> : undefined}
      >
        {t(wizard.isLast ? "platform.wizard.create" : "common.actions.next")}
        {!wizard.isLast && <ArrowRight aria-hidden="true" />}
      </Button>
    </FormFooter>
  );
}

function Failure({ wizard }: { wizard: OrganizationWizard }) {
  const { t } = useTranslation();
  if (!wizard.isLast || !wizard.create.hasFailed) return null;
  const key = wizard.serverError ? wizard.serverError.key : "platform.wizard.failed";
  return <InlineNotice tone="critical">{t(key)}</InlineNotice>;
}

function submitter(wizard: OrganizationWizard) {
  return (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (event.target === event.currentTarget) void wizard.next();
  };
}

/** "Nueva organización" as a wizard on the form template: five steps, then the success page. */
export function NewOrganizationWizard() {
  const { t } = useTranslation();
  const wizard = useOrganizationWizard();
  const title = t("platform.wizard.title");
  useDocumentTitle(title);
  if (wizard.created) return <WizardDone result={wizard.created} />;
  const key = STEP_KEYS[wizard.step - 1] ?? "review";
  const steps = STEP_KEYS.map((id) => ({ id, title: t(`platform.step.${id}.title`) }));
  return (
    <PageShell>
      <PageHeader title={title} />
      <FormLayout
        label={title}
        steps={<FormSteps items={steps} current={wizard.step - 1} />}
        notices={wizard.isLast && wizard.create.hasFailed ? <Failure wizard={wizard} /> : undefined}
        footer={<WizardFooter wizard={wizard} />}
        onSubmit={submitter(wizard)}
      >
        <FormSection
          title={t(`platform.step.${key}.title`)}
          description={t(`platform.step.${key}.description`)}
        >
          <StepBody wizard={wizard} />
        </FormSection>
      </FormLayout>
    </PageShell>
  );
}
