import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { FilterBar } from "../../data-table/FilterBar";
import { GuardedButton } from "../../components/kit/GuardedButton";
import { ListPage } from "../../components/kit/ListPage";
import { buttonVariants } from "../../ui/button-variants";
import { PermitDialog } from "./PermitDialog";
import { PermitQuickView } from "./PermitQuickView";
import { PermitsMap } from "./PermitsMap";
import { PermitsTable } from "./PermitsTable";
import { useOpenState } from "./use-open-state";
import { usePermitsScreen } from "./use-permits-screen";

function PermitListActions({ canCreate, onCreate }: { canCreate: boolean; onCreate: () => void }) {
  const { t } = useTranslation();
  return (
    <>
      <Link to="/releases/permit-types" className={buttonVariants({ variant: "tertiary" })}>
        {t("permits.list.typesLink")}
      </Link>
      <GuardedButton
        blockedReason={canCreate ? null : t("permits.list.noScope")}
        onClick={onCreate}
      >
        {t("permits.list.create")}
      </GuardedButton>
    </>
  );
}

/**
 * W44, permits on the list template. Server paging, search and order live in the address; a row
 * opens its quick view, the code opens W45. Creating needs `permit.manage` and a quadrant in scope.
 */
export function W44Page() {
  const { t } = useTranslation();
  const { controller, query, canCreate } = usePermitsScreen();
  const dialog = useOpenState();
  return (
    <ListPage
      title={t("permits.list.title")}
      description={t("permits.list.hint")}
      actions={<PermitListActions canCreate={canCreate} onCreate={dialog.open} />}
      quickView={<PermitQuickView rows={query.data?.results ?? []} isLoading={query.isLoading} />}
    >
      <FilterBar controller={controller} />
      <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <PermitsTable controller={controller} query={query} />
        <PermitsMap rows={query.data?.results ?? []} />
      </div>
      {dialog.isOpen && <PermitDialog onClose={dialog.close} onSaved={dialog.close} />}
    </ListPage>
  );
}
