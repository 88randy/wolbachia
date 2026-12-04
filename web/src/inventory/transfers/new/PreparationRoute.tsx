import { useTranslation } from "react-i18next";
import { FieldGrid } from "../../../components/kit/FieldGrid";
import { FormSection } from "../../../components/kit/FormSection";
import type { NewTransfer } from "./use-new-transfer";
import { TextField } from "../../../forms/TextField";
import { PreparationLocationField } from "./PreparationLocationField";
import { useFixedOrigin } from "./use-fixed-origin";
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
  const fixed = useFixedOrigin(form);
  return (
    <FormSection title={t("transfers.new.section.route")}>
      <FieldGrid>
        {fields.map((field) =>
          fixed && field.id === "transfer-origin" ? (
            <TextField
              key={field.id}
              id={field.id}
              label={field.label}
              value={`${fixed.name} · ${fixed.code}`}
              readOnly
              hint={t("transfers.new.originFixed")}
            />
          ) : (
            <PreparationLocationField key={field.id} {...field} />
          ),
        )}
      </FieldGrid>
    </FormSection>
  );
}
