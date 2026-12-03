import { Pager } from "../data-table/Pager";
import { TableEmptyState } from "../data-table/DataTableContent";
import { TableSkeleton } from "../ui/TableSkeleton";
import type { TableController, TableData } from "../data-table/table-types";
import type { Catalog } from "./catalogs-query";
interface Props {
  data: TableData<Catalog>;
  controller: TableController;
}
/** Keep the existing navigation mounted while its own server query refreshes. */
export function CatalogNavigationContent({ data, controller }: Props) {
  if (data.error && data.rows.length === 0) return null;
  if (data.isLoading) return <TableSkeleton columns={1} />;
  if (data.rows.length === 0) return <TableEmptyState controller={controller} />;
  // The picker itself leads the toolbar row (CatalogNavigation); only its pager stays here.
  if (!data.paging) return null;
  return (
    <Pager paging={data.paging} controller={controller} labelKey="refresh.filters.catalogPager" />
  );
}
