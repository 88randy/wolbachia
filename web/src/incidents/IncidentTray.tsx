import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { QuickViewButton } from "../components/kit/QuickViewButton";
import { usePeek } from "../components/kit/use-peek";
import { DataTable } from "../data-table/DataTable";
import { IncidentFilters } from "./IncidentFilters";
import { pageTableData } from "../data-table/table-data";
import { useTableUrlState } from "../data-table/use-table-url-state";
import { incidentListOptions, INCIDENT_PAGE_SIZE } from "./incidents-query";
import type { Incident } from "./incidents-query";
import { useIncidentScope } from "./use-incident-scope";
import { INCIDENT_TABLE, incidentTableQuery } from "./incident-table";
import { useIncidentColumns } from "./use-incident-columns";
import { incidentVoidInfo } from "./incident-void-info";
import { IncidentQuickView } from "./IncidentQuickView";

/** W6 rows: a click opens the quick view (`?peek=`); the code link opens the full record. */
function useIncidentRows() {
  const scope = useIncidentScope();
  const controller = useTableUrlState(INCIDENT_TABLE);
  const query = useQuery(
    incidentListOptions(scope, incidentTableQuery(controller.state, scope.identity.activeCenter)),
  );
  const rows = query.data?.results.filter((row): row is Incident => "code" in row) ?? [];
  const table = pageTableData(
    { ...query, data: query.data ? { ...query.data, results: rows } : undefined },
    controller.state.page,
    INCIDENT_PAGE_SIZE,
  );
  return { scope, controller, rows, table, isLoading: query.isLoading };
}

export function IncidentTray() {
  const { t } = useTranslation();
  const peek = usePeek();
  const columns = useIncidentColumns();
  const { scope, controller, rows, table, isLoading } = useIncidentRows();
  return (
    <>
      <IncidentFilters scope={scope} controller={controller} />
      <DataTable
        caption={t("incidents.workspace.title")}
        columns={columns}
        getRowId={(row) => row.id}
        controller={controller}
        data={table}
        voidOf={(row) => incidentVoidInfo(row, t("incidents.workspace.unavailable"))}
        rowLink={(row) => peek.linkFor(row.code)}
        rowActions={(row) => <QuickViewButton code={row.code} />}
      />
      <IncidentQuickView rows={rows} isLoading={isLoading} />
    </>
  );
}
