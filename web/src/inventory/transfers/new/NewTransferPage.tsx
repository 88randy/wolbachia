import { useTranslation } from "react-i18next";
import { useInventoryContext } from "../../use-inventory-context";
import { useCan } from "../../../session/use-can";
import { InlineNotice } from "../../../ui/InlineNotice";
import { PageHeader } from "../../../components/kit/PageHeader";
import { PageShell } from "../../../components/kit/PageShell";
import { useDocumentTitle } from "../../../shell/use-document-title";
import { NewTransferForm } from "./NewTransferForm";

/** W12 preparation on the kit form template; each scope owns a fresh choice model. */
export function NewTransferPage() {
  const scope = useInventoryContext();
  const canCreate = useCan()("transfer.create");
  const { t } = useTranslation();
  useDocumentTitle(t("transfers.new.title"));
  return (
    <PageShell>
      <PageHeader title={t("transfers.new.title")} description={t("transfers.new.description")} />
      {canCreate && scope.identity.isSettled && scope.identity.hasScope !== false ? (
        <NewTransferForm key={scope.context} />
      ) : (
        <InlineNotice tone="warning">{t("transfers.page.denied")}</InlineNotice>
      )}
    </PageShell>
  );
}
