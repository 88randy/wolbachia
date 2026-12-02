import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { columnFacts } from "../InventoryQuickView";
import type { InventoryPeekSource } from "../InventoryQuickView";
import { InventoryListScreen } from "../InventoryListScreen";
import { useTableUrlState } from "../../data-table/use-table-url-state";
import { pageTableData } from "../../data-table/table-data";
import type { DataTableColumn } from "../../data-table/table-types";
import { useFormatDateTime } from "../../format/use-format-date-time";
import { buttonVariants } from "../../ui/button-variants";
import { useCan } from "../../session/use-can";
import { TRANSFER_TABLE } from "./transfer-table";
import { transferListOptions, TRANSFER_PAGE_SIZE } from "./transfer-query";
import type { Transfer, TransferScope } from "./transfer-query";
import { useTransferCounts } from "../use-status-counts";
import { transferLocation } from "./transfer-identities";
import { TransferStates } from "./TransferStates";
function useColumns(): DataTableColumn<Transfer>[] {
  const format = useFormatDateTime();
  const { t } = useTranslation();
  return [
    {
      id: "code",
      headerKey: "transfers.field.code",
      cell: (row) => row.code,
      link: (row) => ({ to: "/inventory/transfers/$code", params: { code: row.code } }),
    },
    {
      id: "route",
      headerKey: "transfers.field.route",
      cell: (row) =>
        `${transferLocation(row, "origin") ?? t("inventory.state.unconfigured")} → ${transferLocation(row, "destination") ?? t("inventory.state.unconfigured")}`,
    },
    {
      id: "state",
      headerKey: "inventory.field.status",
      cell: (row) => <TransferStates state={row.state} lifecycle={row.lifecycle} />,
    },
    {
      id: "created_at",
      headerKey: "inventory.field.createdAt",
      cell: (row) => format(row.created_at),
    },
  ];
}
function usePeekSource(columns: DataTableColumn<Transfer>[]): InventoryPeekSource<Transfer> {
  const { t } = useTranslation();
  return {
    kind: t("discovery.typeOne.transfer"),
    codeOf: (row) => row.code,
    facts: (row) => columnFacts(columns, row, t),
    status: (row) => <TransferStates state={row.state} lifecycle={row.lifecycle} />,
    record: (code) => ({ to: "/inventory/transfers/$code", params: { code } }),
  };
}
function NewTransfer() {
  const { t } = useTranslation();
  if (!useCan()("transfer.create")) return null;
  return (
    <Link to="/inventory/transfers/new" className={buttonVariants({ variant: "primary" })}>
      <Plus aria-hidden="true" />
      {t("transfers.new.action")}
    </Link>
  );
}
/** W12 transfers on the list template: state tabs with counts, server table and quick view. */
export function TransferList({ scope }: { scope: TransferScope }) {
  const { t } = useTranslation();
  const controller = useTableUrlState(TRANSFER_TABLE);
  const query = useQuery(transferListOptions(scope, controller.state));
  const columns = useColumns();
  return (
    <InventoryListScreen
      title={t("transfers.page.title")}
      description={t("transfers.page.purpose")}
      actions={<NewTransfer />}
      source={usePeekSource(columns)}
      controller={controller}
      filters={{ quickCounts: useTransferCounts() }}
      table={{
        columns,
        getRowId: (row) => row.id,
        data: pageTableData(query, controller.state.page, TRANSFER_PAGE_SIZE),
      }}
    />
  );
}
