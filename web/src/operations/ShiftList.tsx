import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { Schemas } from "@wolbachia/api-client";
import { useApiClient } from "../api/ApiClientProvider";
import { ListPage } from "../components/kit/ListPage";
import { QuickViewButton } from "../components/kit/QuickViewButton";
import { usePeek } from "../components/kit/use-peek";
import { DataTable } from "../data-table/DataTable";
import { FilterBar } from "../data-table/FilterBar";
import { pageTableData } from "../data-table/table-data";
import { useTableUrlState } from "../data-table/use-table-url-state";
import { useSessionIdentity } from "../session/use-session-identity";
import { shiftsOptions } from "./shifts-query";
import { SHIFTS_TABLE, SHIFT_PAGE_SIZE } from "./shifts-table";
import { ShiftQuickView } from "./ShiftQuickView";
import { useShiftColumns } from "./use-shift-columns";

const getId = (shift: Schemas["Shift"]) => shift.id;

/** Shifts on the list template: a row opens its quick view, the code link opens W29. */
export function ShiftList() {
  const { t } = useTranslation();
  const controller = useTableUrlState(SHIFTS_TABLE);
  const query = useQuery(shiftsOptions(useApiClient(), useSessionIdentity(), controller.state));
  const peek = usePeek();
  return (
    <ListPage
      title={t("shift.page.title")}
      description={t("shift.page.listHint")}
      quickView={<ShiftQuickView rows={query.data?.results ?? []} isLoading={query.isLoading} />}
    >
      <FilterBar controller={controller} />
      <DataTable
        density="compact"
        caption={t("shift.page.title")}
        columns={useShiftColumns()}
        getRowId={getId}
        controller={controller}
        data={pageTableData(query, controller.state.page, SHIFT_PAGE_SIZE)}
        rowLink={(row) => peek.linkFor(row.code)}
        rowActions={(row) => <QuickViewButton code={row.code} />}
      />
    </ListPage>
  );
}
