import type { UseFormReturn } from "react-hook-form";
import type { MotorcycleValues } from "./motorcycle-schema";
import { useTranslation } from "react-i18next";
import { FieldGrid } from "../components/kit/FieldGrid";
import { MotorcycleCreateField } from "./MotorcycleCreateField";
export function MotorcycleCreateFields({ form }: { form: UseFormReturn<MotorcycleValues> }) {
  const { t } = useTranslation();
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-3 border-0 p-0">
      <legend className="mb-1 p-0 text-sm font-semibold text-ink">
        {t("fleet.summary.identity")}
      </legend>
      <FieldGrid>
        <MotorcycleCreateField form={form} name="code" />
        <MotorcycleCreateField form={form} name="plate" />
      </FieldGrid>
    </fieldset>
  );
}
