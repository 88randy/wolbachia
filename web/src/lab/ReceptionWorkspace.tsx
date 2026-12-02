import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ListPage } from "../components/kit/ListPage";
import { FilterBar } from "../data-table/FilterBar";
import { InfoHint } from "../ui/InfoHint";
import { NoPermissionState } from "../states/NoPermissionState";
import { ReceptionHeaderActions } from "./ReceptionHeader";
import { ReceptionScanner } from "./ReceptionScanner";
import { ReceptionSummary } from "./ReceptionSummary";
import { ReceptionViewSelect } from "./ReceptionViewSelect";
import { ReceptionTable } from "./ReceptionTable";
import { useReceptionWorkspace } from "./use-reception-workspace";

type Workspace = ReturnType<typeof useReceptionWorkspace>;

function ReceptionPurpose() {
  const { t } = useTranslation();
  return (
    <>
      {t("labReception.page.subtitle")} <InfoHint text={t("labReception.page.scope")} />
    </>
  );
}

/** The one toolbar row: scan field, view tabs, then the list's search, "Filtros" and chips. */
function ReceptionToolbar({ workspace, scanForm }: { workspace: Workspace; scanForm: ReactNode }) {
  const { controller, view, canRead, changeView } = workspace;
  return (
    <FilterBar
      controller={controller}
      start={
        <>
          {scanForm}
          <ReceptionViewSelect view={view} canRead={canRead} onChange={changeView} />
        </>
      }
    />
  );
}

/**
 * W34 on the list template: saved views with their counts, then one toolbar row with the
 * continuous scan field, the view tabs and the filters; scan results are announced below it.
 */
export function ReceptionWorkspace() {
  const { t } = useTranslation();
  const workspace = useReceptionWorkspace();
  const { actions, controller, view, canRead, canCount } = workspace;
  return (
    <ListPage
      title={t("labReception.page.title")}
      description={<ReceptionPurpose />}
      actions={<ReceptionHeaderActions actions={actions} canCount={canCount} />}
      views={<ReceptionSummary state={controller.state} />}
    >
      <ReceptionScanner
        actions={actions}
        toolbar={(scanForm) => <ReceptionToolbar workspace={workspace} scanForm={scanForm} />}
      />
      {view === "expected" && !canRead ? (
        <NoPermissionState areaId="lab" />
      ) : (
        <ReceptionTable key={view} controller={controller} view={view} actions={actions} />
      )}
    </ListPage>
  );
}
