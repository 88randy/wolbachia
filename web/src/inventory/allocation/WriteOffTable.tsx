import { useTranslation } from "react-i18next";
import { DataTable } from "../../data-table/DataTable";
import { WriteOffFilters } from "./WriteOffFilters";
import { VoidWriteOffDialog } from "./VoidWriteOffDialog";
import { useWriteOffActions, useWriteOffRead } from "./use-write-off-table";
import type { AllocationScope, WriteOff } from "./allocation-query";
const rowId = (row: WriteOff) => row.id;
/** Paging, filters and ordering are server-side and retained in the URL. */
export function WriteOffTable({ scope, route }: { scope: AllocationScope; route: string }) {
  const { t } = useTranslation();
  const read = useWriteOffRead(scope, route);
  const actions = useWriteOffActions();
  const table = {
    ...read,
    caption: t("allocation.writeOff.tableCaption"),
    getRowId: rowId,
    voidOf: actions.voidOf,
    rowMenu: actions.rowMenu,
  };
  const dialog = actions.voiding && {
    scope,
    row: actions.voiding,
    label: t("allocation.writeOff.recordLabel", { date: actions.voiding.date }),
    onClose: actions.close,
  };
  return (
    <>
      <WriteOffFilters controller={read.controller} />
      <DataTable {...table} />
      {dialog && <VoidWriteOffDialog {...dialog} />}
    </>
  );
}
