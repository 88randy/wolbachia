import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { DataTable } from "../data-table/DataTable";
import { pageTableData } from "../data-table/table-data";
import type { DataTableColumn } from "../data-table/table-types";
import { useFormatDateTime } from "../format/use-format-date-time";
import { useLanguage } from "../i18n/use-language";
import { changeReasonKey } from "../operations/motorcycle-change-reason";
import { EmptyState } from "../ui/EmptyState";
import { fleetUsesOptions } from "./fleet-uses-query";
import type { MotorcycleUse } from "./fleet-uses-query";
import { FLEET_PAGE_SIZE } from "./fleet-table";
import type { FleetRecordScope } from "./use-fleet-scope";
import { useFleetUsesTable } from "./use-fleet-uses-table";

function ShiftLink({ code }: { code: string }) {
  const { t } = useTranslation();
  return (
    <Link
      to="/operations/shifts/$code"
      params={{ code }}
      aria-label={t("shift.uses.openShift", { code })}
    >
      {code}
    </Link>
  );
}

function useUseColumns(): DataTableColumn<MotorcycleUse>[] {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const format = useFormatDateTime();
  const km = (value: number | null) => (value === null ? "…" : value.toLocaleString(language));
  const end = (row: MotorcycleUse) =>
    row.ended_at_device ? format(row.ended_at_device) : t("shift.uses.inProgress");
  const reason = (row: MotorcycleUse) =>
    row.reason_code ? t(changeReasonKey(row.reason_code)) : t("shift.uses.firstSegment");
  return [
    {
      id: "shift",
      headerKey: "shift.uses.shift",
      cell: (row) => <ShiftLink code={row.shift_code} />,
    },
    { id: "from", headerKey: "shift.uses.from", cell: (row) => format(row.started_at_device) },
    { id: "to", headerKey: "shift.uses.to", cell: end },
    {
      id: "km",
      headerKey: "shift.uses.km",
      align: "end",
      cell: (row) => `${km(row.start_km)} → ${km(row.end_km)}`,
    },
    { id: "reason", headerKey: "shift.uses.reason", cell: reason },
  ];
}

/** Which shifts used this motorcycle, newest first; a server-paged table (needs `shift.read`). */
export function MotorcycleUses({
  motorcycle,
  scope,
}: {
  motorcycle: string;
  scope: FleetRecordScope;
}) {
  const { t } = useTranslation();
  const controller = useFleetUsesTable();
  const columns = useUseColumns();
  const query = useQuery(fleetUsesOptions(scope, motorcycle, controller.state));
  if (query.data?.count === 0) return <EmptyState kind="noData" message={t("shift.uses.empty")} />;
  return (
    <DataTable<MotorcycleUse>
      caption={t("shift.uses.history")}
      columns={columns}
      getRowId={(row) => row.id}
      controller={controller}
      data={pageTableData(query, controller.state.page, FLEET_PAGE_SIZE)}
    />
  );
}
