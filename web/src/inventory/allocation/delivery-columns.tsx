import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { Schemas } from "@wolbachia/api-client";
import { StatusBadge } from "@/components/kit/StatusBadge";
import type { DataTableColumn } from "../../data-table/table-types";
import { useFormatCalendarDate, useFormatNumber } from "../../format/use-formatters";
import { useLocationNames } from "../use-location-names";
import { useInventoryContext } from "../use-inventory-context";
import { courierDirectoryOptions } from "./allocation-query";
import { statusOf } from "./use-assignment-panel";
import { courierState } from "./use-assignment-route";

export type DeliveryRow = Schemas["SupplyAssignmentRead"];

/** The delivery editor of the row's day and courier (the courier travels in history state). */
export function deliveryLink(row: DeliveryRow) {
  return {
    to: "/inventory/assignments/new" as const,
    search: { date: row.date },
    state: courierState(row.courier_id),
  };
}

function nextKey(row: DeliveryRow) {
  const status = statusOf(row);
  if (status === "released")
    return row.lifecycle?.signature?.state === "pending_phone"
      ? ("allocation.delivery.next.pendingPhone" as const)
      : ("allocation.delivery.next.released" as const);
  if (status === "received") return "allocation.delivery.next.received" as const;
  if (status === "cancelled") return "allocation.delivery.next.cancelled" as const;
  return "allocation.delivery.next.planned" as const;
}

/** The courier's display name, or "—" while the directory loads or when it is not visible. */
export function useCourierName() {
  const scope = useInventoryContext();
  const people = useQuery(courierDirectoryOptions(scope, "/inventory/assignments")).data;
  return (row: DeliveryRow) =>
    people?.find((person) => person.id === row.courier_id)?.display_name ?? "—";
}

const STATUS_COLUMN: DataTableColumn<DeliveryRow> = {
  id: "status",
  headerKey: "allocation.delivery.col.status",
  cell: (row) => <StatusBadge domain="delivery" state={statusOf(row) ?? "planned"} />,
};

export function useDeliveryColumns(): DataTableColumn<DeliveryRow>[] {
  const { t } = useTranslation();
  const formatDay = useFormatCalendarDate();
  const formatNumber = useFormatNumber();
  const nameOfLocation = useLocationNames();
  const courierName = useCourierName();
  return [
    {
      id: "courier",
      headerKey: "allocation.delivery.col.courier",
      cell: courierName,
      link: deliveryLink,
    },
    { id: "date", headerKey: "allocation.delivery.col.date", cell: (row) => formatDay(row.date) },
    {
      id: "origin",
      headerKey: "allocation.delivery.col.origin",
      cell: (row) => nameOfLocation(row.origin_id) ?? "—",
    },
    {
      id: "lines",
      headerKey: "allocation.delivery.col.lines",
      align: "end",
      cell: (row) => formatNumber(row.lines.length),
      link: deliveryLink,
    },
    STATUS_COLUMN,
    { id: "hint", headerKey: "allocation.delivery.col.next", cell: (row) => t(nextKey(row)) },
  ];
}
