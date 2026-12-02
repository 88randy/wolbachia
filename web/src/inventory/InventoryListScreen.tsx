import type { RowData } from "@tanstack/react-table";
import type { ReactNode } from "react";
import { ListPage } from "../components/kit/ListPage";
import { DataTable } from "../data-table/DataTable";
import type { DataTableProps } from "../data-table/DataTable";
import { FilterBar } from "../data-table/FilterBar";
import type { FilterBarProps } from "../data-table/FilterBar";
import { InventoryQuickView, usePeekRows } from "./InventoryQuickView";
import type { InventoryPeekSource } from "./InventoryQuickView";

type TableProps<Row extends RowData> = Omit<
  DataTableProps<Row>,
  "caption" | "controller" | "rowLink" | "rowActions"
>;

export interface InventoryListScreenProps<Row extends RowData> {
  title: string;
  description?: ReactNode;
  /** The primary action ("Nuevo …"). */
  actions?: ReactNode;
  /** The row's quick view: facts, status and the record link. */
  source: InventoryPeekSource<Row>;
  /** FilterBar options (quick-tab counts, extra pickers). */
  filters?: Omit<FilterBarProps, "controller">;
  controller: FilterBarProps["controller"];
  table: TableProps<Row>;
  /** A persistent condition above the toolbar (read-only custody). */
  notice?: ReactNode;
  /** Content after the table (the locations map, a justification form). */
  children?: ReactNode;
}

/**
 * The inventory lists on the kit list template: header, one toolbar row, the server table and
 * the quick view in `?peek=`. A row click opens the quick view; the code link opens the record.
 */
export function InventoryListScreen<Row extends RowData>(props: InventoryListScreenProps<Row>) {
  const { title, source, controller, table } = props;
  const peekRows = usePeekRows(source.codeOf);
  return (
    <ListPage
      title={title}
      description={props.description}
      actions={props.actions}
      quickView={
        <InventoryQuickView
          source={source}
          rows={table.data.rows}
          isLoading={table.data.isLoading}
        />
      }
    >
      {props.notice}
      <FilterBar controller={controller} {...props.filters} />
      <DataTable
        caption={title}
        controller={controller}
        density="compact"
        {...table}
        {...peekRows}
      />
      {props.children}
    </ListPage>
  );
}
