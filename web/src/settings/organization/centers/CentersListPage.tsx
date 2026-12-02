import { useQuery } from "@tanstack/react-query";
import type { UseQueryResult } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ListPage } from "../../../components/kit/ListPage";
import { QuickViewButton } from "../../../components/kit/QuickViewButton";
import { usePeek } from "../../../components/kit/use-peek";
import { DataTable } from "../../../data-table/DataTable";
import { FilterBar } from "../../../data-table/FilterBar";
import { pageTableData } from "../../../data-table/table-data";
import type { TableController } from "../../../data-table/table-types";
import { useTableUrlState } from "../../../data-table/use-table-url-state";
import { useCan } from "../../../session/use-can";
import { Button } from "../../../ui/Button";
import { CENTER_CREATE, CENTERS_TABLE, centersListOptions } from "./centers-api";
import type { CenterRow } from "./centers-api";
import { CenterFormDialog } from "./CenterFormDialog";
import { CenterQuickView } from "./CenterQuickView";
import { useCenterColumns } from "./use-center-columns";
import { useCenterMenu } from "./use-center-menu";
import { useCentersScope } from "./use-centers-scope";

const getCenterId = (center: CenterRow) => center.id;
type CentersQuery = UseQueryResult<{ count: number; results: CenterRow[] }>;

function EditDialog({
  center,
  onClose,
}: {
  center: CenterRow | undefined;
  onClose: (center: undefined) => void;
}) {
  return (
    <CenterFormDialog
      key={center?.id ?? "none"}
      trigger={<span hidden />}
      center={center}
      open={center !== undefined}
      onOpenChange={(open) => {
        if (!open) onClose(undefined);
      }}
    />
  );
}

function NewCenterButton() {
  const { t } = useTranslation();
  return (
    <CenterFormDialog
      trigger={
        <Button leadingIcon={<Plus aria-hidden="true" />}>{t("centersAdmin.action.new")}</Button>
      }
    />
  );
}

/** Row click opens the quick view; the code opens the record; "⋯" edits or closes. */
function CentersTable({ controller, query }: { controller: TableController; query: CentersQuery }) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState<CenterRow>();
  const peek = usePeek();
  return (
    <>
      <DataTable
        density="compact"
        caption={t("centersAdmin.page.title")}
        columns={useCenterColumns()}
        getRowId={getCenterId}
        controller={controller}
        data={pageTableData(query, controller.state.page, CENTERS_TABLE.pageSize)}
        rowMenu={useCenterMenu(setEditing)}
        rowLink={(row) => peek.linkFor(row.code)}
        rowActions={(row) => <QuickViewButton code={row.code} />}
      />
      <EditDialog center={editing} onClose={setEditing} />
    </>
  );
}

/** Settings → Organización → Centros: the centers list (no W-code in docs/web-screens.md). */
export function CentersListPage() {
  const { t } = useTranslation();
  const can = useCan();
  const controller = useTableUrlState(CENTERS_TABLE);
  const query = useQuery(centersListOptions(useCentersScope(), controller.state));
  return (
    <ListPage
      title={t("centersAdmin.page.title")}
      description={t("centersAdmin.page.description")}
      actions={can(CENTER_CREATE) ? <NewCenterButton /> : undefined}
      quickView={<CenterQuickView rows={query.data?.results} isLoading={query.isLoading} />}
    >
      <FilterBar controller={controller} />
      <CentersTable controller={controller} query={query} />
    </ListPage>
  );
}
