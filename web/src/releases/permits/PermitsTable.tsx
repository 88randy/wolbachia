import { useTranslation } from "react-i18next";
import { QuickViewButton } from "../../components/kit/QuickViewButton";
import { usePeek } from "../../components/kit/use-peek";
import { DataTable } from "../../data-table/DataTable";
import { pageTableData } from "../../data-table/table-data";
import type { TableController } from "../../data-table/table-types";
import { PERMITS_PAGE_SIZE } from "./permits-query";
import type { Permit } from "./permits-query";
import { usePermitColumns } from "./use-permit-columns";
import type { usePermitsScreen } from "./use-permits-screen";

const getPermitId = (row: Permit): string => row.id;

interface Props {
  controller: TableController;
  query: ReturnType<typeof usePermitsScreen>["query"];
}

/** Server-paged table of permits; a row opens its quick view, the code opens W45. */
export function PermitsTable({ controller, query }: Props) {
  const { t } = useTranslation();
  const peek = usePeek();
  return (
    <DataTable
      density="compact"
      caption={t("permits.list.caption")}
      columns={usePermitColumns()}
      getRowId={getPermitId}
      controller={controller}
      data={pageTableData(query, controller.state.page, PERMITS_PAGE_SIZE)}
      rowLink={(row) => peek.linkFor(row.code)}
      rowActions={(row) => <QuickViewButton code={row.code} />}
    />
  );
}
