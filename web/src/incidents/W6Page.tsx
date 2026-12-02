import { useSearch } from "@tanstack/react-router";
import { centerIdentity } from "../centers/center-filter";
import { useTranslation } from "react-i18next";
import { ListPage } from "../components/kit/ListPage";
import { IncidentCounts } from "./IncidentCounts";
import { IncidentTray } from "./IncidentTray";
import { useIncidentScope, incidentScopeKey } from "./use-incident-scope";

/** W6 on the kit list template: saved views with counts, one toolbar row, table and quick view. */
export function W6Page() {
  const { t } = useTranslation();
  const sessionScope = useIncidentScope();
  const search = useSearch({ strict: false });
  const center =
    "center" in search && typeof search.center === "string" ? search.center : undefined;
  const scope = { ...sessionScope, identity: centerIdentity(sessionScope.identity, center) };
  return (
    <ListPage
      key={incidentScopeKey(scope.identity)}
      title={t("incidents.workspace.title")}
      description={t("incidents.workspace.purpose")}
      views={<IncidentCounts scope={scope} />}
      footnote={t("incidents.workspace.orderHint")}
    >
      <IncidentTray />
    </ListPage>
  );
}
