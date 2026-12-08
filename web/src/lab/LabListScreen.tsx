import { useQuery } from "@tanstack/react-query";
import type { UseQueryOptions, UseQueryResult } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { RowData } from "@tanstack/react-table";
import type { MessageKey } from "@wolbachia/i18n";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ListPage } from "../components/kit/ListPage";
import { QuickView } from "../components/kit/QuickView";
import { usePeek } from "../components/kit/use-peek";
import { DataTable } from "../data-table/DataTable";
import { FilterBar } from "../data-table/FilterBar";
import { pageTableData } from "../data-table/table-data";
import type {
  DataTableColumn,
  TableController,
  TableQueryConfig,
  TableState,
  VoidInfo,
} from "../data-table/table-types";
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
  /** Opens the row in the list's `QuickView` (`?peek=<code>`): row click and first cell. */
  detail?: LabDetailSource<Row>;
  /** The "⋯" menu of the row. */
  rowActions?: (row: Row) => ReactNode;
  /** Voided rows (shown with "Incluir anulados"): struck through with reason and author. */
  voidOf?: (row: Row) => VoidInfo | null;
  /** The primary action(s) of the header ("Nuevo ..."), last the main one. */
  actions?: ReactNode;
  /** One notice above the filters (a gate that blocks writes). */
  notice?: ReactNode;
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
  detail: LabDetailSource<Row> | undefined;
  rows: readonly Row[] | undefined;
  isLoading: boolean;
}

function LabQuickView<Row>({ detail, rows = [], isLoading }: LabQuickViewProps<Row>) {
  if (!detail) return null;
  return (
    <QuickView kind={detail.kind}>
      {(code) => <LabPeek detail={peeked(rows, detail, code)} isLoading={isLoading} />}
    </QuickView>
  );
}

interface LabTableProps<Row extends RowData> extends LabListScreenProps<Row> {
  controller: TableController;
  query: UseQueryResult<Page<Row>>;
}

/** The server table: row click and the first cell open the quick view. */
function LabTable<Row extends RowData>(props: LabTableProps<Row>) {
  const { t } = useTranslation();
  const peek = usePeek();
  const { detail, controller } = props;
  return (
    <DataTable<Row>
      density="compact"
      caption={t(props.titleKey)}
      columns={withPeekLink(props.columns, detail)}
      getRowId={props.getRowId}
      controller={controller}
      data={pageTableData(props.query, controller.state.page, props.table.pageSize)}
      voidOf={props.voidOf}
      rowLink={detail && ((row: Row) => peek.linkFor(detail.codeOf(row)))}
      rowActions={props.rowActions}
    />
  );
}

/** Shared lab list on the kit list template: one toolbar row, server table and quick view. */
export function LabListScreen<Row extends RowData>(props: LabListScreenProps<Row>) {
  const { t } = useTranslation();
  const controller = useTableUrlState(props.table);
  const query = useQuery(props.options(useLabScope(), controller.state));
  return (
    <ListPage
      title={t(props.titleKey)}
      description={t(props.descriptionKey)}
      actions={props.actions}
      quickView={
        <LabQuickView
          detail={props.detail}
          rows={query.data?.results}
          isLoading={query.isLoading}
        />
      }
    >
      {props.notice}
      <FilterBar controller={controller} />
      {props.gate?.(controller.state) ?? (
        <LabTable {...props} controller={controller} query={query} />
      )}
    </ListPage>
  );
}
