/* eslint-disable max-lines-per-function -- fast mode (demo 2026-11-20): declarative column list. */
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useCenterColumns } from "../data-table/center-column";
import type { DataTableColumn } from "../data-table/table-types";
import { useFormatCalendarDate } from "../format/use-formatters";
import { useLanguage } from "../i18n/use-language";
import { StatusBadge } from "@/components/kit/StatusBadge";
import { typeLabel } from "./activity-labels";
import type { CommunityActivity } from "./community-query";

/** Columns of W52. Neighbor names and phones never exist in the record, so none can show. */
export function useActivityColumns(): readonly DataTableColumn<CommunityActivity>[] {
  const { i18n } = useTranslation();
  const { language } = useLanguage();
  const formatCalendarDate = useFormatCalendarDate();
  const columns = useMemo<DataTableColumn<CommunityActivity>[]>(
    () => [
      {
        id: "activity_date",
        headerKey: "community.column.date",
        cell: (r) => (
          <span className="whitespace-nowrap">{formatCalendarDate(r.activity_date)}</span>
        ),
      },
      {
        id: "code",
        headerKey: "community.column.code",
        cell: (r) => <span className="whitespace-nowrap">{r.code}</span>,
      },
      {
        id: "type",
        headerKey: "community.column.type",
        cell: (r) => typeLabel(r.type_snapshot, language),
      },
      {
        id: "zone",
        headerKey: "community.column.zone",
        cell: (r) => <span className="whitespace-nowrap">{r.zone_code}</span>,
      },
      {
        id: "attendance",
        headerKey: "community.column.attendance",
        align: "end",
        cell: (r) => new Intl.NumberFormat(i18n.language).format(r.attendance),
      },
      { id: "agreements", headerKey: "community.column.agreements", cell: (r) => r.agreements },
      {
        id: "incident",
        headerKey: "community.column.incident",
        cell: (r) => r.incident?.code ?? "",
        link: (r) =>
          r.incident === null
            ? undefined
            : { to: "/incidents/$code", params: { code: r.incident.code } },
      },
      {
        id: "status",
        headerKey: "community.column.status",
        cell: (r) => (
          <StatusBadge domain="communityActivity" state={r.is_voided ? "voided" : "active"} />
        ),
      },
    ],
    [i18n.language, language, formatCalendarDate],
  );
  return useCenterColumns(columns, (r) => r.center_id, { after: "code" });
}
