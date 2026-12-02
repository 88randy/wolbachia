import { useTranslation } from "react-i18next";
import { FormSection } from "../../../components/kit/FormSection";
import type { NewTransfer } from "./use-new-transfer";
import { PreparationStockEditor } from "./PreparationStockEditor";
export function PreparationItems({ form }: { form: NewTransfer }) {
  const { t } = useTranslation();
  const hasRoute = Boolean(form.draft.originId && form.draft.destinationId);
  return (
    <FormSection title={t("transfers.new.section.items")} description={t("transfers.new.advisory")}>
      {hasRoute ? (
        <PreparationStockEditor form={form} />
      ) : (
        <p className="m-0 text-label text-ink-2">{t("transfers.new.pickRouteFirst")}</p>
      )}
    </FormSection>
  );
}
