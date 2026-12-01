import { useTranslation } from "react-i18next";
import { FormGrid, FormField } from "../../../components/templates/FormGrid";
import { FormSection } from "../../../components/templates/FormSection";
import type { NewTransfer } from "./use-new-transfer";
import { PreparationLocationField } from "./PreparationLocationField";
function useRouteFields(form: NewTransfer) {
  const { t } = useTranslation();
  const isDisabled = form.isBusy || form.isFrozen;
  return [
    {
      id: "transfer-origin",
      label: t("transfers.new.origin"),
      value: form.draft.originId,
      counterpart: form.draft.destinationId,
      isDisabled,
      onChange: form.setOrigin,
    },
    {
      id: "transfer-destination",
      label: t("transfers.new.destination"),
      value: form.draft.destinationId,
      counterpart: form.draft.originId,
      isDisabled,
      onChange: form.setDestination,
    },
  ];
}
export function PreparationRoute({ form }: { form: NewTransfer }) {
  const { t } = useTranslation();
  const fields = useRouteFields(form);
  return (
    <FormSection title={t("transfers.new.section.route")}>
      <FormGrid>
        {fields.map((field) => (
          <FormField key={field.id}>
            <PreparationLocationField {...field} />
          </FormField>
        ))}
      </FormGrid>
    </FormSection>
  );
}
