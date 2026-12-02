import { Link } from "@tanstack/react-router";
import { useQueries, useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ListPage } from "../../components/kit/ListPage";
import { StatusBadge } from "../../components/kit/StatusBadge";
import { DataTable } from "../../data-table/DataTable";
import { FilterBar } from "../../data-table/FilterBar";
import { pageTableData } from "../../data-table/table-data";
import { useTableUrlState } from "../../data-table/use-table-url-state";
import { useFormatCalendarDate } from "../../format/use-formatters";
import { buttonVariants } from "../../ui/button-variants";
import { useInventoryContext } from "../use-inventory-context";
import { InventoryQuickView, columnFacts, usePeekRows } from "../InventoryQuickView";
import type { InventoryPeekSource } from "../InventoryQuickView";
import { CancelDeliveryDialog } from "./CancelDeliveryDialog";
import { DELIVERY_TABLE } from "./allocation-table";
import { ALLOCATION_PAGE_SIZE, deliveryCountOptions, deliveryListOptions } from "./allocation-query";
import { deliveryLink, useCourierName, useDeliveryColumns } from "./delivery-columns";
import type { DeliveryRow } from "./delivery-columns";
import { statusOf } from "./use-assignment-panel";
import { useDeliveryMenu } from "./use-delivery-menu";

const COUNTED = ["", "planned", "released", "received", "cancelled"] as const;

function useDeliveryCounts() {
  const scope = useInventoryContext();
  const counts = useQueries({
    queries: COUNTED.map((status) => deliveryCountOptions(scope, status)),
  }).map((result) => result.data);
  if (counts.some((value) => value === undefined)) return undefined;
  return Object.fromEntries(COUNTED.map((status, index) => [status, counts[index] ?? 0]));
}

/**
 * Deliveries have no human code in the API: the quick view keys them by id inside `?peek` only
 * (issue 451 gap), titled with the courier, and opens the day's delivery editor.
 */
function usePeekSource(): InventoryPeekSource<DeliveryRow> {
  const { t } = useTranslation();
  const columns = useDeliveryColumns();
  const courierName = useCourierName();
  const formatDay = useFormatCalendarDate();
  return {
    kind: t("allocation.delivery.kind"),
    codeOf: (row) => row.id,
    title: (row) => `${courierName(row)} · ${formatDay(row.date)}`,
    facts: (row) => columnFacts(columns, row, t),
    status: (row) => <StatusBadge domain="delivery" state={statusOf(row) ?? "planned"} />,
    record: (_code, row) => row && deliveryLink(row),
  };
}

/** W15 deliveries by day and courier on the list template, with status tabs and a quick view. */
export function DeliveryList() {
  const { t } = useTranslation();
  const scope = useInventoryContext();
  const controller = useTableUrlState(DELIVERY_TABLE);
  const query = useQuery(deliveryListOptions(scope, controller.state));
  const formatDay = useFormatCalendarDate();
  const counts = useDeliveryCounts();
  const columns = useDeliveryColumns();
  const source = usePeekSource();
  const peekRows = usePeekRows(source.codeOf);
  const menu = useDeliveryMenu();
  return (
    <ListPage
      title={t("allocation.assignment.title")}
      description={t("allocation.delivery.listDescription")}
      actions={
        <Link to="/inventory/assignments/new" className={buttonVariants({ variant: "primary" })}>
          <Plus aria-hidden="true" />
          {t("allocation.delivery.new")}
        </Link>
      }
      quickView={
        <InventoryQuickView
          source={source}
          rows={query.data?.results ?? []}
          isLoading={query.isLoading}
        />
      }
    >
      <FilterBar controller={controller} quickCounts={counts} />
      <DataTable
        caption={t("allocation.assignment.title")}
        columns={columns}
        controller={controller}
        getRowId={(row) => row.id}
        rowMenu={menu.rowMenu}
        data={pageTableData(query, controller.state.page, ALLOCATION_PAGE_SIZE)}
        {...peekRows}
      />
      {menu.voiding && (
        <CancelDeliveryDialog
          assignment={menu.voiding}
          label={t("allocation.delivery.cancelOf", { date: formatDay(menu.voiding.date) })}
          onClose={menu.close}
        />
      )}
    </ListPage>
  );
}
