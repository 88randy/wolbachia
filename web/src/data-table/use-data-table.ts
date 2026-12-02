import {
  createColumnHelper,
  rowSelectionFeature,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import type { RowData } from "@tanstack/react-table";
import type { TFunction } from "i18next";
import { useMemo, useRef } from "react";
import type { RefObject } from "react";
import { useTranslation } from "react-i18next";
import type { DataTableColumn } from "./table-types";
import { useRowSelection } from "./use-row-selection";

// Table v9 recomputes its row models when these change identity: keep them at module level.
const features = tableFeatures({ rowSelectionFeature });
export type DataTableFeatures = typeof features;

interface UseDataTableOptions<Row extends RowData> {
  columns: readonly DataTableColumn<Row>[];
  rows: readonly Row[];
  getRowId: (row: Row) => string;
  /** `undefined`: the table has no selection. */
  isSelectable: ((row: Row) => boolean) | undefined;
}

/**
 * Cells read the latest column through `latest`, so the TanStack column (and the cell component
 * `flexRender` mounts from it) keeps its identity while the screen rebuilds its column array on
 * every render: cells re-render instead of remounting, and a focused link in a cell keeps focus.
 */
function toTableColumns<Row extends RowData>(
  latest: RefObject<readonly DataTableColumn<Row>[]>,
  t: TFunction,
) {
  const helper = createColumnHelper<DataTableFeatures, Row>();
  return helper.columns(
    latest.current.map(({ id, headerKey }) =>
      helper.display({
        id,
        header: t(headerKey),
        cell: ({ row }) => latest.current.find((column) => column.id === id)?.cell(row.original),
      }),
    ),
  );
}

/**
 * TanStack Table (headless, ADR 0001 decision 21) as the row, column and selection model of the
 * `DataTable`. Sorting, filtering and paging are NOT done here: they are server-side, so the
 * rows it gets are already the page to show.
 */
export function useDataTable<Row extends RowData>(options: UseDataTableOptions<Row>) {
  const { columns, rows, getRowId, isSelectable } = options;
  const { t } = useTranslation();
  const [rowSelection, setRowSelection] = useRowSelection(rows);
  const latest = useRef(columns);
  latest.current = columns;
  const shape = columns.map((column) => `${column.id}:${column.headerKey}`).join("|");
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `shape` is the columns' identity.
  const tableColumns = useMemo(() => toTableColumns(latest, t), [shape, t]);
  return useTable({
    features,
    columns: tableColumns,
    data: rows,
    getRowId,
    state: { rowSelection },
    onRowSelectionChange: setRowSelection,
    enableRowSelection: isSelectable === undefined ? false : (row) => isSelectable(row.original),
  });
}
