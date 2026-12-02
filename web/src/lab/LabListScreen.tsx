import { useQuery } from "@tanstack/react-query";
import type { UseQueryOptions } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { RowData } from "@tanstack/react-table";
import type { MessageKey } from "@wolbachia/i18n";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { QuickView } from "../components/kit/QuickView";
import { usePeek } from "../components/kit/use-peek";
import { ListPage } from "../components/templates/ListPage";
import { DataTable } from "../data-table/DataTable";
import { FilterBar } from "../data-table/FilterBar";
import { pageTableData } from "../data-table/table-data";
import type { DataTableColumn, TableQueryConfig, TableState } from "../data-table/table-types";
import { useTableUrlState } from "../data-table/use-table-url-state";
import type { LabDetailSource } from "./lab-detail";
import { LabPeek } from "./LabPeek";
import type { LabScope } from "./lab-query";
import { useLabScope } from "./use-lab-scope";

interface Page<Row> {
  count: number;
  results: Row[];
}

interface LabListScreenProps<Row extends RowData> {
  titleKey: MessageKey;
  descriptionKey: MessageKey;
  table: TableQueryConfig;
  options: (scope: LabScope, state: TableState) => UseQueryOptions<Page<Row>, Error, Page<Row>>;
  columns: readonly DataTableColumn<Row>[];
  getRowId: (row: Row) => string;
  /** Opens the row in the list's `QuickView` (`?peek=<code>`) from its first cell. */
  detail?: LabDetailSource<Row>;
  /** The "⋯" menu of the row. */
  rowActions?: (row: Row) => ReactNode;
  actions?: ReactNode;
  /** A node replaces the table (and `options` must be disabled) while the filters are not queryable. */
  gate?: (state: TableState) => ReactNode;
}

/** The first cell links to the row's quick view, keeping the list's filters in the URL. */
function PeekLink({ code, children }: { code: string; children: ReactNode }) {
  const peek = usePeek();
  return (
    <Link {...peek.linkFor(code)} className="font-semibold text-action hover:underline">
      {children}
    </Link>
  );
}

function withPeekLink<Row extends RowData>(
  columns: readonly DataTableColumn<Row>[],
  detail: LabDetailSource<Row> | undefined,
): DataTableColumn<Row>[] {
  if (detail === undefined) return [...columns];
  return columns.map((column, index) =>
    index === 0
      ? {
          ...column,
          cell: (row: Row) => <PeekLink code={detail.codeOf(row)}>{column.cell(row)}</PeekLink>,
        }
      : column,
  );
}

function peeked<Row>(rows: readonly Row[], detail: LabDetailSource<Row>, code: string) {
  const row = rows.find((candidate) => detail.codeOf(candidate) === code);
  return row === undefined ? undefined : detail.of(row);
}

interface LabQuickViewProps<Row> {
  detail: LabDetailSource<Row>;
  rows: readonly Row[] | undefined;
  isLoading: boolean;
}

function LabQuickView<Row>({ detail, rows = [], isLoading }: LabQuickViewProps<Row>) {
  return (
    <QuickView kind={detail.kind}>
      {(code) => <LabPeek detail={peeked(rows, detail, code)} isLoading={isLoading} />}
    </QuickView>
  );
}

/** Shared list screen of the lab area: header, URL filters, a server-paged table and a quick view. */
export function LabListScreen<Row extends RowData>(props: LabListScreenProps<Row>) {
  const { titleKey, descriptionKey, table, options, getRowId, detail } = props;
  const { t } = useTranslation();
  const controller = useTableUrlState(table);
  const query = useQuery(options(useLabScope(), controller.state));
  const gated = props.gate?.(controller.state);
  const columns = withPeekLink(props.columns, detail);
  return (
    <ListPage title={t(titleKey)} description={t(descriptionKey)} actions={props.actions}>
      <FilterBar controller={controller} />
      {gated ?? (
        <DataTable
          caption={t(titleKey)}
          columns={columns}
          getRowId={getRowId}
          controller={controller}
          data={pageTableData(query, controller.state.page, table.pageSize)}
          rowActions={props.rowActions}
        />
      )}
      {detail && (
        <LabQuickView detail={detail} rows={query.data?.results} isLoading={query.isLoading} />
      )}
    </ListPage>
  );
}
