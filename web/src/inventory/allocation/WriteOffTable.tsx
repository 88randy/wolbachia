import { useTranslation } from "react-i18next";
import { DataTable } from "../../data-table/DataTable";
import { FilterBar } from "../../data-table/FilterBar";
import { InventoryQuickView, columnFacts, usePeekRows } from "../InventoryQuickView";
import type { InventoryPeekSource } from "../InventoryQuickView";
import { VoidWriteOffDialog } from "./VoidWriteOffDialog";
import { useWriteOffActions, useWriteOffRead } from "./use-write-off-table";
import type { AllocationScope, WriteOff } from "./allocation-query";

const rowId = (row: WriteOff) => row.id;

/** Write-offs have no human code: `?peek` holds the id (issue 451 gap), titled by its target. */
function usePeekSource(read: ReturnType<typeof useWriteOffRead>): InventoryPeekSource<WriteOff> {
  const { t } = useTranslation();
  const target = read.columns.find((column) => column.id === "target");
  return {
    kind: t("allocation.writeOff.kind"),
    codeOf: rowId,
    ...(target ? { title: target.cell } : {}),
    facts: (row) => columnFacts(read.columns, row, t).filter((fact) => fact.id !== "target"),
  };
}

/** Paging, filters and ordering are server-side and retained in the URL. */
export function WriteOffTable({ scope, route }: { scope: AllocationScope; route: string }) {
  const { t } = useTranslation();
  const read = useWriteOffRead(scope, route);
  const actions = useWriteOffActions();
  const source = usePeekSource(read);
  const dialog = actions.voiding && {
    scope,
    row: actions.voiding,
    label: t("allocation.writeOff.recordLabel", { date: actions.voiding.date }),
    onClose: actions.close,
  };
  return (
    <>
      <FilterBar controller={read.controller} />
      <DataTable
        density="compact"
        {...read}
        caption={t("allocation.writeOff.tableCaption")}
        getRowId={rowId}
        voidOf={actions.voidOf}
        rowMenu={actions.rowMenu}
        {...usePeekRows(rowId)}
      />
      <InventoryQuickView source={source} rows={read.data.rows} isLoading={read.data.isLoading} />
      {dialog && <VoidWriteOffDialog {...dialog} />}
    </>
  );
}
