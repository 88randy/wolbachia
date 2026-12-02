import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ListPage } from "../../components/kit/ListPage";
import { InventoryQuickView, columnFacts, usePeekRows } from "../InventoryQuickView";
import type { InventoryPeekSource } from "../InventoryQuickView";
import { DataTable } from "../../data-table/DataTable";
import { FilterBar } from "../../data-table/FilterBar";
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
/** W12 transfers on the list template: state tabs with counts, server table and quick view. */
export function TransferList({ scope }: { scope: TransferScope }) {
  const { t } = useTranslation();
  const controller = useTableUrlState(TRANSFER_TABLE);
  const query = useQuery(transferListOptions(scope, controller.state));
  const columns = useColumns();
  const source = usePeekSource(columns);
  const peekRows = usePeekRows(source.codeOf);
  const counts = useTransferCounts();
  const canCreate = useCan()("transfer.create");
  return (
    <ListPage
      title={t("transfers.page.title")}
      description={t("transfers.page.purpose")}
      quickView={
        <InventoryQuickView
          source={source}
          rows={query.data?.results ?? []}
          isLoading={query.isLoading}
        />
      }
      actions={
        canCreate && (
          <Link to="/inventory/transfers/new" className={buttonVariants({ variant: "primary" })}>
            <Plus aria-hidden="true" />
            {t("transfers.new.action")}
          </Link>
        )
      }
    >
      <FilterBar controller={controller} quickCounts={counts} />
      <DataTable
        caption={t("transfers.page.title")}
        columns={columns}
        controller={controller}
        getRowId={(row) => row.id}
        data={pageTableData(query, controller.state.page, TRANSFER_PAGE_SIZE)}
        {...peekRows}
      />
    </ListPage>
  );
}
