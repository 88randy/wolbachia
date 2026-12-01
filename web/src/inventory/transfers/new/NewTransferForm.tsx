import { useTranslation } from "react-i18next";
import { useNewTransfer } from "./use-new-transfer";
import { PreparationRoute } from "./PreparationRoute";
import { PreparationItems } from "./PreparationItems";
import { PreparationActions } from "./PreparationActions";
import { PreparationAuthorization } from "./PreparationAuthorization";

export function NewTransferForm() {
  const { t } = useTranslation();
  const form = useNewTransfer();
  if (form.needsAuthorization) return <PreparationAuthorization form={form} />;
  return (
    <form
      aria-label={t("transfers.new.title")}
      className="flex min-w-0 flex-col gap-6 rounded-2xl border border-line bg-surface p-6 shadow-card"
      onSubmit={(event) => {
        event.preventDefault();
        void form.submit();
      }}
    >
      <PreparationRoute form={form} />
      <PreparationItems form={form} />
      <PreparationActions form={form} />
    </form>
  );
}
