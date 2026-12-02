import type { ReactTable, RowData } from "@tanstack/react-table";
import { useTranslation } from "react-i18next";
import { Button } from "../ui/Button";
import { DataTableGrid } from "./DataTableGrid";
import { TableRefreshNotice } from "./TableRefreshNotice";
import { EmptyState } from "../ui/EmptyState";
import { ErrorState } from "../ui/ErrorState";
import { TableSkeleton } from "../ui/TableSkeleton";
import type {
  DataTableColumn,
  RowSelectionConfig,
  TableController,
  TablePresentation,
  TableData,
  VoidInfo,
} from "./table-types";
import type { DataTableFeatures } from "./use-data-table";

interface DataTableContentProps<TRow extends RowData> extends TablePresentation<TRow> {
  caption: string;
  table: ReactTable<DataTableFeatures, TRow>;
  columns: readonly DataTableColumn<TRow>[];
  controller: TableController;
  data: TableData<TRow>;
  voidOf: ((row: TRow) => VoidInfo | null) | undefined;
  selection: RowSelectionConfig<TRow> | undefined;
}

/** A way back to the first page, only when the address is not on it (a page past the end fails). */
function firstPageOf(controller: TableController): (() => void) | undefined {
  const { page, cursor } = controller.state;
  if (controller.config.paging === "page" && page > 1) {
    return () => {
      controller.goToPage(1);
    };
  }
  if (controller.config.paging === "cursor" && cursor !== null) {
    return () => {
      controller.goToCursor(null);
    };
  }
  return undefined;
}

function TableFailure(props: { error: unknown; onRetry: () => void; controller: TableController }) {
  const { t } = useTranslation();
  const onFirstPage = firstPageOf(props.controller);
  return (
    <ErrorState error={props.error} onRetry={props.onRetry}>
      {onFirstPage && (
        <Button variant="secondary" onClick={onFirstPage}>
          {t("table.pager.first")}
        </Button>
      )}
    </ErrorState>
  );
}

/** No rows yet versus no rows for these filters (with "Clear filters"). */
export function TableEmptyState({ controller }: { controller: TableController }) {
  const { t } = useTranslation();
  if (!controller.hasActiveFilters)
    return <EmptyState kind="noData" message={t("table.empty.title")} />;
  return (
    <EmptyState
      kind="noResults"
      message={t("table.empty.filteredTitle")}
      actionLabel={t("table.filters.clear")}
      onAction={controller.clearFilters}
    />
  );
}

/** Chooses what the table area shows: the failure, the first load, "no results" or the rows. */
export function DataTableContent<TRow extends RowData>(props: DataTableContentProps<TRow>) {
  const { data, controller, ...grid } = props;
  if (data.error !== null && data.rows.length === 0) {
    return <TableFailure error={data.error} onRetry={data.refetch} controller={controller} />;
  }
  if (data.isLoading) return <TableSkeleton columns={grid.columns.length} />;
  if (data.rows.length === 0) return <TableEmptyState controller={controller} />;
  return (
    <>
      <TableRefreshNotice error={data.error} onRetry={data.refetch} />
      <DataTableGrid {...grid} controller={controller} />
    </>
  );
}
