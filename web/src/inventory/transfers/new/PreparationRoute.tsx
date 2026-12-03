import { useTranslation } from "react-i18next";
import { FieldGrid } from "../../../components/kit/FieldGrid";
import { FormSection } from "../../../components/kit/FormSection";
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
      <FieldGrid>
        {fields.map((field) => (
          <PreparationLocationField key={field.id} {...field} />
        ))}
      </FieldGrid>
    </FormSection>
  );
}
