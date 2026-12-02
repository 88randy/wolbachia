import { useTranslation } from "react-i18next";
import { usePeek } from "../../components/kit/use-peek";
import { DataTable } from "../../data-table/DataTable";
import { FilterBar } from "../../data-table/FilterBar";
import { pageTableData } from "../../data-table/table-data";
import { PERMITS_PAGE_SIZE } from "./permits-query";
import type { PermitType } from "./permits-query";
import { usePermitTypeColumns } from "./use-permit-type-columns";
import type { usePermitTypesScreen } from "./use-permit-types-screen";

const getTypeId = (row: PermitType): string => row.id;

/** Server-paged table of permit types with the shared filter bar; a row opens its quick view. */
export function PermitTypesTable({ screen }: { screen: ReturnType<typeof usePermitTypesScreen> }) {
  const { t } = useTranslation();
  const peek = usePeek();
  const { controller, query } = screen;
  return (
    <>
      <FilterBar controller={controller} />
      <DataTable
        density="compact"
        caption={t("permits.types.caption")}
        columns={usePermitTypeColumns()}
        getRowId={getTypeId}
        controller={controller}
        data={pageTableData(query, controller.state.page, PERMITS_PAGE_SIZE)}
        rowLink={(row) => peek.linkFor(row.code)}
      />
    </>
  );
}
