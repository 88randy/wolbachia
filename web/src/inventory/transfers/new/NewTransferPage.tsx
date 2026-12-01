import { useTranslation } from "react-i18next";
import { useInventoryContext } from "../../use-inventory-context";
import { useCan } from "../../../session/use-can";
import { InlineNotice } from "../../../ui/InlineNotice";
import { PageFrame } from "../../../components/templates/PageFrame";
import { PageHeader } from "../../../components/templates/PageHeader";
import { useDocumentTitle } from "../../../shell/use-document-title";
import { NewTransferForm } from "./NewTransferForm";

/** W12 preparation uses the current transfer action; each scope owns a fresh choice model. */
export function NewTransferPage() {
  const scope = useInventoryContext();
  const canCreate = useCan()("transfer.create");
  const { t } = useTranslation();
  useDocumentTitle(t("transfers.new.title"));
  return (
    <PageFrame>
      <PageHeader title={t("transfers.new.title")} description={t("transfers.new.description")} />
      {canCreate && scope.identity.isSettled && scope.identity.hasScope !== false ? (
        <NewTransferForm key={scope.context} />
      ) : (
        <InlineNotice tone="warning">{t("transfers.page.denied")}</InlineNotice>
      )}
    </PageFrame>
  );
}
