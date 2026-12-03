import { StatusBadge } from "@/components/kit/StatusBadge";
import { useSearch } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { columnFacts } from "../InventoryQuickView";
import type { InventoryPeekSource } from "../InventoryQuickView";
import { InventoryListScreen } from "../InventoryListScreen";
import { useTableUrlState } from "../../data-table/use-table-url-state";
import type { DataTableColumn } from "../../data-table/table-types";
import { operationTableData } from "../../operations/read-access";
import { useFormatDateTime } from "../../format/use-format-date-time";
import { useInventoryContext } from "../use-inventory-context";
import { useDiscrepancyCounts } from "../use-status-counts";
import {
  DISCREPANCY_TABLE,
  DISCREPANCY_PAGE_SIZE,
  discrepancyListOptions,
} from "./discrepancy-query";
import type { Discrepancy } from "./discrepancy-query";
import { discrepancyFolio } from "./discrepancy-labels";

function useColumns(): DataTableColumn<Discrepancy>[] {
  const format = useFormatDateTime();
  const search = useSearch({ strict: false });
  return [
    {
      id: "code",
      headerKey: "discrepancies.field.code",
      cell: (row) => discrepancyFolio(row.code),
      link: (row) => ({ to: "/inventory/discrepancies/$code", params: { code: row.code }, search }),
    },
    { id: "transfer", headerKey: "discrepancies.field.transfer", cell: (row) => row.transfer.code },
    {
      id: "status",
      headerKey: "discrepancies.field.status",
      cell: (row) => <StatusBadge domain="discrepancy" state={row.status} />,
    },
    {
      id: "created_at",
      headerKey: "discrepancies.field.createdAt",
      cell: (row) => format(row.created_at),
    },
  ];
}
function usePeekSource(columns: DataTableColumn<Discrepancy>[]): InventoryPeekSource<Discrepancy> {
  const { t } = useTranslation();
  return {
    kind: t("discovery.typeOne.discrepancy"),
    codeOf: (row) => row.code,
    facts: (row) => columnFacts(columns, row, t),
    status: (row) => <StatusBadge domain="discrepancy" state={row.status} />,
    record: (code) => ({ to: "/inventory/discrepancies/$code", params: { code } }),
  };
}
/** W14 transfer differences on the list template, with the row's quick view. */
export function DiscrepancyList() {
  const { t } = useTranslation();
  const scope = useInventoryContext();
  const controller = useTableUrlState(DISCREPANCY_TABLE);
  const query = useQuery(discrepancyListOptions(scope, controller.state));
  const columns = useColumns();
  return (
    <InventoryListScreen
      title={t("discrepancies.page.title")}
      description={t("discrepancies.page.purpose")}
      source={usePeekSource(columns)}
      controller={controller}
      filters={{ quickCounts: useDiscrepancyCounts() }}
      table={{
        columns,
        getRowId: (row) => row.id,
        data: operationTableData(query, controller.state.page, DISCREPANCY_PAGE_SIZE),
      }}
    />
  );
}
