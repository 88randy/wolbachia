import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { QuickViewButton } from "../components/kit/QuickViewButton";
import { usePeek } from "../components/kit/use-peek";
import { DataTable } from "../data-table/DataTable";
import { FleetFilters } from "./FleetFilters";
import { pageTableData } from "../data-table/table-data";
import { useTableUrlState } from "../data-table/use-table-url-state";
import { useFormatDateTime } from "../format/use-format-date-time";
import { useFleetScope } from "./use-fleet-scope";
import { useVoidReasonLabel, voidInfoOf } from "../void";
import { fleetListOptions } from "./fleet-query";
import { FLEET_PAGE_SIZE, FLEET_TABLE } from "./fleet-table";
import { FleetQuickView } from "./FleetQuickView";
import { useFleetColumns } from "./use-fleet-columns";
import { useFleetCounts } from "./use-fleet-counts";
import { useFleetAuthor } from "./use-fleet-author";
import { useDisplaySettled } from "../session/use-visible-session-state";
import { CardSkeleton } from "../ui/CardSkeleton";

function useFleetRows() {
  const controller = useTableUrlState(FLEET_TABLE);
  const scope = useFleetScope("", controller.state.filters["center"]);
  const query = useQuery(fleetListOptions(scope, controller.state));
  const counts = useFleetCounts(scope, controller.state);
  const isSettled = useDisplaySettled(scope.identity.isSettled);
  return { controller, query, counts, isSettled };
}

/** The motorcycle table: a row opens the quick view (`?peek=`), the code opens W21. */
export function FleetTable() {
  const { t } = useTranslation();
  const peek = usePeek();
  const { controller, query, counts, isSettled } = useFleetRows();
  const columns = useFleetColumns();
  const author = useFleetAuthor();
  const format = useFormatDateTime();
  const reasonLabel = useVoidReasonLabel();
  if (!isSettled) return <CardSkeleton />;
  return (
    <>
      <FleetFilters controller={controller} quickCounts={counts} />
      <DataTable
        density="compact"
        caption={t("fleet.table.caption")}
        columns={columns}
        getRowId={(item) => item.id}
        controller={controller}
        rowLink={(row) => peek.linkFor(row.code)}
        rowActions={(row) => <QuickViewButton code={row.code} />}
        data={pageTableData(query, controller.state.page, FLEET_PAGE_SIZE)}
        voidOf={(item) => voidInfoOf(item, author, { formatWhen: format, reasonLabel })}
      />
      <FleetQuickView rows={query.data?.results ?? []} isLoading={query.isLoading} />
    </>
  );
}
