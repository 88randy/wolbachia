import { useTranslation } from "react-i18next";
import { DataTable } from "../../data-table/DataTable";
import { useReconciliationColumns } from "./use-reconciliation-columns";
import type { useReconciliationView } from "./use-reconciliation-view";
import type { ReconciliationRow } from "./reconciliation-equation";
import { useReconciliationRowMenu } from "./use-reconciliation-row-menu";
import { usePeekRows } from "../InventoryQuickView";

/** Each line shows delivered, used, returned and the difference; its ⋯ menu offers what is allowed. */
export function ReconciliationTable({
  view,
  onJustify,
}: {
  view: ReturnType<typeof useReconciliationView>;
  onJustify: (row: ReconciliationRow) => void;
}) {
  const { t } = useTranslation();
  const columns = useReconciliationColumns(view);
  const peekRows = usePeekRows((row: ReconciliationRow) => row.reconciliation.id);
  const rowMenu = useReconciliationRowMenu(onJustify);
  return (
    <DataTable
      density="compact"
      caption={t("allocation.reconciliation.tableCaption")}
      columns={columns}
      controller={view.controller}
      getRowId={(row) => row.key}
      data={view.data}
      rowMenu={rowMenu}
      {...peekRows}
    />
  );
}
