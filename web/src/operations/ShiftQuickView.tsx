import { useTranslation } from "react-i18next";
import type { Schemas } from "@wolbachia/api-client";
import type { Fact } from "../components/kit/FactList";
import { RowQuickView } from "../components/kit/RowQuickView";
import { StatusBadge } from "../components/kit/StatusBadge";
import { useFormatDateTime } from "../format/use-format-date-time";
import { useFormatNumber } from "../format/use-formatters";
import { useCouriers } from "../scheduling/use-directories";

type Shift = Schemas["Shift"];

function useShiftFacts(): (row: Shift) => Fact[] {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  const formatNumber = useFormatNumber();
  const courierName = useCouriers([]).nameOf;
  const unavailable = t("shift.field.unavailable");
  return (row) => [
    { id: "courier", label: t("shift.field.courierShort"), value: courierName(row.courier) },
    { id: "moto", label: t("shift.field.motorcycle"), value: row.motorcycle_code },
    { id: "opened", label: t("shift.field.opened"), value: format(row.opened_at_device) },
    {
      id: "closed",
      label: t("shift.field.closed"),
      value: row.closed_at_device ? format(row.closed_at_device) : unavailable,
    },
    {
      id: "odoOpen",
      label: t("shift.field.odometerOpen"),
      value: formatNumber(row.odometer_open_km),
    },
    {
      id: "odoClose",
      label: t("shift.field.odometerClose"),
      value: row.odometer_close_km === null ? unavailable : formatNumber(row.odometer_close_km),
    },
  ];
}

/** The shift in `?peek=`: who, which motorcycle, when and the odometer readings. */
export function ShiftQuickView({
  rows,
  isLoading,
}: {
  rows: readonly Shift[];
  isLoading: boolean;
}) {
  const { t } = useTranslation();
  return (
    <RowQuickView
      kind={t("discovery.typeOne.shift")}
      rows={rows}
      codeOf={(row) => row.code}
      isLoading={isLoading}
      facts={useShiftFacts()}
      status={(row) => <StatusBadge domain="shift" state={row.status} />}
      record={(code) => ({ to: "/operations/shifts/$code", params: { code } })}
    />
  );
}
