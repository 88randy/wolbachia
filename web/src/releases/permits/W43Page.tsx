import { useTranslation } from "react-i18next";
import { GuardedButton } from "../../components/kit/GuardedButton";
import { ListPage } from "../../components/kit/ListPage";
import { EmptyState } from "../../ui/EmptyState";
import { PermitTypeDialog } from "./PermitTypeDialog";
import { PermitTypeQuickView } from "./PermitTypeQuickView";
import { PermitTypesTable } from "./PermitTypesTable";
import { useOpenState } from "./use-open-state";
import { usePermitTypesScreen } from "./use-permit-types-screen";

/**
 * W43, permit types. The empty state explains what a type is for and offers the first one.
 * Creating needs `permit.manage` with whole-organization scope; otherwise the button stays
 * focusable and says why in its tooltip. A type is immutable: no edit, no delete.
 */
export function W43Page() {
  const { t } = useTranslation();
  const screen = usePermitTypesScreen();
  const dialog = useOpenState();
  const create = (
    <GuardedButton
      blockedReason={screen.canCreate ? null : t("permits.types.noScope")}
      onClick={dialog.open}
    >
      {t(screen.isFirstUse ? "permits.types.createFirst" : "permits.types.create")}
    </GuardedButton>
  );
  const rows = screen.query.data?.results ?? [];
  return (
    <ListPage
      title={t("permits.types.title")}
      description={t("permits.types.hint")}
      actions={screen.isFirstUse ? undefined : create}
      quickView={<PermitTypeQuickView rows={rows} isLoading={screen.query.isLoading} />}
    >
      {screen.isFirstUse ? (
        <EmptyState kind="noData" message={t("permits.types.emptyHint")} action={create} />
      ) : (
        <PermitTypesTable screen={screen} />
      )}
      {dialog.isOpen && <PermitTypeDialog onClose={dialog.close} onCreated={dialog.close} />}
    </ListPage>
  );
}
