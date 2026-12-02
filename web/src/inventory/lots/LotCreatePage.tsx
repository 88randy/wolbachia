import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { PageHeader } from "../../components/kit/PageHeader";
import { PageShell } from "../../components/kit/PageShell";
import { useDocumentTitle } from "../../shell/use-document-title";
import { InventoryCreateGate } from "../InventoryCreateGate";

/** W10, receive supplies: the arrival of one lot, on the kit form template. */
export function LotCreatePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  useDocumentTitle(t("inventory.page.newLot"));
  return (
    <PageShell>
      <PageHeader title={t("inventory.page.newLot")} />
      <InventoryCreateGate
        kind="lots"
        onSaved={(record) => {
          void navigate({ to: "/inventory/lots/$code", params: { code: record.code } });
        }}
      />
    </PageShell>
  );
}
