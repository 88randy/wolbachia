import { useId } from "react";
import { useTranslation } from "react-i18next";
import { FieldGrid } from "../components/kit/FieldGrid";
import { FormFooter } from "../components/kit/FormFooter";
import { FormLayout } from "../components/kit/FormLayout";
import { FormSheetCancel, useFormSheetDirty } from "../components/kit/FormSheet";
import { FormSection } from "../components/kit/FormSection";
import { FormAlert } from "../forms/FormAlert";
import { SubmitButton } from "../forms/SubmitButton";
import { MotorcycleCreateField } from "./MotorcycleCreateField";
import { useCreateMotorcycle } from "./use-create-motorcycle";

function CreateFooter({ isBusy }: { isBusy: boolean }) {
  const { t } = useTranslation();
  return (
    <FormFooter>
      <FormSheetCancel />
      <SubmitButton
        label={t("common.actions.save")}
        busyLabel={t("fleet.create.busy")}
        isBusy={isBusy}
      />
    </FormFooter>
  );
}

/** W20 create form, in the list's side panel: code and plate; the list refreshes on save. */
export function CreateMotorcycleForm({ onCreated }: { onCreated: () => void }) {
  const { t } = useTranslation();
  const id = useId();
  const controller = useCreateMotorcycle(onCreated);
  useFormSheetDirty(controller.form.formState.isDirty);
  const alert = controller.failure !== undefined && (
    <FormAlert
      id={id}
      ref={controller.alertRef}
      title={t("fleet.create.failure")}
      text={t(controller.failure)}
    />
  );
  return (
    <FormLayout
      label={t("fleet.create.title")}
      surface="plain"
      onSubmit={controller.submit}
      notices={alert}
      footer={<CreateFooter isBusy={controller.form.formState.isSubmitting} />}
    >
      <FormSection title={t("fleet.summary.identity")}>
        <FieldGrid>
          <MotorcycleCreateField form={controller.form} name="code" />
          <MotorcycleCreateField form={controller.form} name="plate" />
        </FieldGrid>
      </FormSection>
    </FormLayout>
  );
}
