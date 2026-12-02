import type { SubmitEvent } from "react";
import { useTranslation } from "react-i18next";
import { FormFooter } from "../../components/kit/FormFooter";
import { FormLayout } from "../../components/kit/FormLayout";
import { FormSection } from "../../components/kit/FormSection";
import { TypeFormStatus } from "./TypeFormStatus";
import { TypeEditorFields } from "./TypeEditorFields";
import { TypeEditorActions } from "./TypeEditorActions";
import { TypeAvailabilityNotice } from "./TypeAvailabilityNotice";
import type { TypeEditorProps } from "./type-editor-props";
import type { TypeFormController } from "./use-type-form";

export interface EditorFormProps extends TypeEditorProps {
  controller: TypeFormController;
  canSave: boolean;
  isOwnerBlocked: boolean;
  isOnline: boolean;
}

function TypeEditorNotices(props: EditorFormProps) {
  return (
    <>
      <TypeAvailabilityNotice
        isOnline={props.isOnline}
        isReady={props.isReady}
        isSettled={props.scope.identity.isSettled}
      />
      <TypeFormStatus controller={props.controller} isBlocked={props.isOwnerBlocked} />
    </>
  );
}

/** W64 type form (inside the list's side panel): notices, fields and a sticky footer. */
export function TypeEditorForm(props: EditorFormProps) {
  const { t } = useTranslation();
  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (props.canSave) void props.controller.save();
  }
  return (
    <FormLayout
      label={t("incidentTypes.form.label")}
      surface="plain"
      onSubmit={submit}
      notices={<TypeEditorNotices {...props} />}
      footer={
        <FormFooter status={t("incidentTypes.form.retainedRules")}>
          <TypeEditorActions {...props} />
        </FormFooter>
      }
    >
      <FormSection
        title={t("incidentTypes.form.label")}
        description={t("incidentTypes.form.reminder")}
      >
        <TypeEditorFields {...props} />
      </FormSection>
    </FormLayout>
  );
}
