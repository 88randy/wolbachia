import { useTranslation } from "react-i18next";
import { FieldGrid } from "../components/kit/FieldGrid";
import { FormFooter } from "../components/kit/FormFooter";
import { FormLayout } from "../components/kit/FormLayout";
import { FormSection } from "../components/kit/FormSection";
import { SubmitButton } from "../forms/SubmitButton";
import { optionKindOf, useParameterLabels } from "./parameter-labels";
import type { RuleParameter } from "./rules-query";
import { useIssueText } from "./use-issue-text";
import { useNewVersionForm } from "./use-new-version-form";
import { VersionComparison } from "./VersionComparison";
import { VersionDateField } from "./VersionDateField";
import { VersionReasonField } from "./VersionReasonField";
import { VersionOptionField } from "./VersionOptionField";
import { VersionValueField } from "./VersionValueField";
import { NewVersionIntro } from "./NewVersionIntro";
import { NewVersionFeedback } from "./NewVersionFeedback";

type FormState = ReturnType<typeof useNewVersionForm>;

function NewVersionFields({ parameter, state }: { parameter: RuleParameter; state: FormState }) {
  const { t } = useTranslation();
  const labels = useParameterLabels();
  const fields = { form: state.form, errorText: useIssueText(parameter, state.serverBounds) };
  return (
    <FormSection title={t("rules.form.title")}>
      <div className="flex flex-col gap-5">
        <FieldGrid>
          {optionKindOf(parameter.key) === undefined ? (
            <VersionValueField {...fields} unit={labels.unit(parameter.unit)} />
          ) : (
            <VersionOptionField {...fields} parameterKey={parameter.key} />
          )}
          <VersionDateField {...fields} />
        </FieldGrid>
        <VersionReasonField {...fields} />
        <VersionComparison parameter={parameter} control={state.form.control} />
      </div>
    </FormSection>
  );
}

/** Adding a version keeps the existing validation, draft and server-confirmed write path. */
export function NewVersionForm({ parameter }: { parameter: RuleParameter }) {
  const { t } = useTranslation();
  const state = useNewVersionForm(parameter);
  const hasFeedback = state.refusal !== undefined || state.isSaved;
  return (
    <FormLayout
      label={t("rules.form.title")}
      onSubmit={state.submit}
      notices={hasFeedback ? <NewVersionFeedback state={state} /> : undefined}
      footer={
        <FormFooter status={<NewVersionIntro parameter={parameter} />}>
          <SubmitButton
            label={t("rules.form.submit")}
            busyLabel={t("rules.form.busy")}
            isBusy={state.isBusy}
          />
        </FormFooter>
      }
    >
      <NewVersionFields parameter={parameter} state={state} />
    </FormLayout>
  );
}
