import { useState } from "react";
import { useTranslation } from "react-i18next";
import { GuardedButton } from "../../components/kit/GuardedButton";
import { ListPage } from "../../components/kit/ListPage";
import { Button } from "../../ui/Button";
import { EmptyState } from "../../ui/EmptyState";
import { PermitTypeQuickView } from "./PermitTypeQuickView";
import { PermitTypeSheet } from "./PermitTypeSheet";
import { PermitTypesTable } from "./PermitTypesTable";
import { usePermitTypesScreen } from "./use-permit-types-screen";

type Screen = ReturnType<typeof usePermitTypesScreen>;

/**
 * "Nuevo tipo" and its side panel. Without `permit.manage` on the whole organization the button
 * stays focusable and says why in its tooltip; no panel is mounted.
 */
function CreateType({ screen }: { screen: Screen }) {
  const { t } = useTranslation();
  const [isOpen, setOpen] = useState(false);
  const label = t(screen.isFirstUse ? "permits.types.createFirst" : "permits.types.create");
  if (!screen.canCreate)
    return <GuardedButton blockedReason={t("permits.types.noScope")}>{label}</GuardedButton>;
  return (
    <PermitTypeSheet trigger={<Button>{label}</Button>} open={isOpen} onOpenChange={setOpen} />
  );
}

/**
 * W43, permit types. The empty state explains what a type is for and offers the first one.
 * A type is immutable: no edit, no delete.
 */
export function W43Page() {
  const { t } = useTranslation();
  const screen = usePermitTypesScreen();
  const rows = screen.query.data?.results ?? [];
  return (
    <ListPage
      title={t("permits.types.title")}
      description={t("permits.types.hint")}
      actions={screen.isFirstUse ? undefined : <CreateType screen={screen} />}
      quickView={<PermitTypeQuickView rows={rows} isLoading={screen.query.isLoading} />}
    >
      {screen.isFirstUse ? (
        <EmptyState
          kind="noData"
          message={t("permits.types.emptyHint")}
          action={<CreateType screen={screen} />}
        />
      ) : (
        <PermitTypesTable screen={screen} />
      )}
    </ListPage>
  );
}
