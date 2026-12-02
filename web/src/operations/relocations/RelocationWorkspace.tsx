import { useQuery } from "@tanstack/react-query";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { ListPage } from "../../components/kit/ListPage";
import { usePeek } from "../../components/kit/use-peek";
import { DataTable } from "../../data-table/DataTable";
import { FilterBar } from "../../data-table/FilterBar";
import { useTableUrlState } from "../../data-table/use-table-url-state";
import { operationTableData } from "../read-access";
import { relocationListOptions, RELOCATION_PAGE_SIZE } from "./relocations-query";
import type { Relocation, RelocationScope } from "./relocations-query";
import { RELOCATION_TABLE, relocationTableQuery } from "./relocation-table";
import { useRelocationColumns } from "./use-relocation-columns";
import { RelocationSheet } from "./RelocationSheet";

function voidOf(row: Relocation, t: TFunction) {
  if (!row.voided_at) return null;
  return {
    reason: row.void_reason_code,
    note: row.void_reason,
    author: t("relocations.workspace.unavailable"),
  };
}

/** W31 on the list template; the decision opens in the quick view (`?peek=<proposal code>`). */
export function RelocationWorkspace({ scope }: { scope: RelocationScope }) {
  const { t } = useTranslation();
  const peek = usePeek();
  const controller = useTableUrlState(RELOCATION_TABLE);
  const query = useQuery(relocationListOptions(scope, relocationTableQuery(controller.state)));
  return (
    <ListPage
      title={t("relocations.workspace.title")}
      description={t("relocations.workspace.defaultView")}
      quickView={<RelocationSheet scope={scope} rows={query.data?.results ?? []} />}
    >
      <FilterBar controller={controller} />
      <DataTable
        density="compact"
        caption={t("relocations.workspace.title")}
        columns={useRelocationColumns()}
        controller={controller}
        getRowId={(row) => row.id}
        data={operationTableData(query, controller.state.page, RELOCATION_PAGE_SIZE)}
        voidOf={(row) => voidOf(row, t)}
        rowLink={(row) => peek.linkFor(row.code)}
      />
    </ListPage>
  );
}
