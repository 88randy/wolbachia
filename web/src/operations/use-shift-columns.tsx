import { StatusBadge } from "@/components/kit/StatusBadge";
import type { Schemas } from "@wolbachia/api-client";
import type { DataTableColumn } from "../data-table/table-types";
import { useFormatDateTime } from "../format/use-format-date-time";
import { useCouriers } from "../scheduling/use-directories";
export function useShiftColumns(): readonly DataTableColumn<Schemas["Shift"]>[] {
  const format = useFormatDateTime();
  const courierName = useCouriers([]).nameOf;
  return [
    {
      id: "code",
      headerKey: "shift.field.code",
      cell: (shift) => shift.code,
      link: (shift) => ({ to: "/operations/shifts/$code", params: { code: shift.code } }),
    },
    {
      id: "opened_at_device",
      headerKey: "shift.field.opened",
      cell: (shift) => format(shift.opened_at_device),
    },
    {
      id: "motorcycle",
      headerKey: "shift.field.motorcycle",
      cell: (shift) => shift.motorcycle_code,
    },
    {
      id: "courier",
      headerKey: "shift.field.courier",
      cell: (shift) => courierName(shift.courier),
    },
    {
      id: "status",
      headerKey: "shift.field.lifecycle",
      cell: (shift) => <StatusBadge domain="shift" state={shift.status} />,
    },
  ];
}
