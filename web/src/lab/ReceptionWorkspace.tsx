import { useTranslation } from "react-i18next";
import { ListPage } from "../components/kit/ListPage";
import { FilterBar } from "../data-table/FilterBar";
import { InfoHint } from "../ui/InfoHint";
import { NoPermissionState } from "../states/NoPermissionState";
import { ReceptionHeaderActions } from "./ReceptionHeader";
import { ReceptionScanner } from "./ReceptionScanner";
import { ReceptionViewSelect } from "./ReceptionViewSelect";
import { ReceptionTable } from "./ReceptionTable";
import { useReceptionWorkspace } from "./use-reception-workspace";

function ReceptionPurpose() {
  const { t } = useTranslation();
  return (
    <>
      {t("labReception.page.subtitle")}{" "}
      <InfoHint text={`${t("labReception.page.scope")} ${t("labReception.summary.hint")}`} />
    </>
  );
}

/**
 * W34 on the list template: the views (status tabs with their totals), then one toolbar row with
 * the continuous scan field and the list's search and filters; scan results are announced below.
 */
export function ReceptionWorkspace() {
  const { t } = useTranslation();
  const { actions, controller, view, canRead, canCount, changeView } = useReceptionWorkspace();
  return (
    <ListPage
      title={t("labReception.page.title")}
      description={<ReceptionPurpose />}
      actions={<ReceptionHeaderActions actions={actions} canCount={canCount} />}
      views={
        <ReceptionViewSelect
          view={view}
          canRead={canRead}
          state={controller.state}
          onChange={changeView}
        />
      }
    >
      <ReceptionScanner
        actions={actions}
        toolbar={(scanForm) => <FilterBar controller={controller} start={scanForm} />}
      />
      {view === "expected" && !canRead ? (
        <NoPermissionState areaId="lab" />
      ) : (
        <ReceptionTable key={view} controller={controller} view={view} actions={actions} />
      )}
    </ListPage>
  );
}
