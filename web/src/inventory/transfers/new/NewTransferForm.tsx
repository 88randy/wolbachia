import { useTranslation } from "react-i18next";
import { FormLayout } from "../../../components/kit/FormLayout";
import { useNewTransfer } from "./use-new-transfer";
import { PreparationRoute } from "./PreparationRoute";
import { PreparationItems } from "./PreparationItems";
import { PreparationActions, PreparationNotices } from "./PreparationActions";
import { PreparationAuthorization } from "./PreparationAuthorization";

/** Route and items as form sections; the submit and what blocks it in the sticky footer. */
export function NewTransferForm() {
  const { t } = useTranslation();
  const form = useNewTransfer();
  if (form.needsAuthorization) return <PreparationAuthorization form={form} />;
  return (
    <FormLayout
      label={t("transfers.new.title")}
      onSubmit={(event) => {
        event.preventDefault();
        void form.submit();
      }}
      notices={<PreparationNotices form={form} />}
      footer={<PreparationActions form={form} />}
    >
      <PreparationRoute form={form} />
      <PreparationItems form={form} />
    </FormLayout>
  );
}
