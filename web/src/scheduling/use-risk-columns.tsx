import type { Schemas } from "@wolbachia/api-client";
import { useTranslation } from "react-i18next";
import type { DataTableColumn } from "../data-table/table-types";
import { useFormatDateTime } from "../format/use-format-date-time";
import { StatusPill } from "../ui/StatusPill";

type Risk = Schemas["Risk"];
const TONE = { high: "critical", medium: "warning", low: "success" } as const;

function provenanceColumns(formatTime: (iso: string) => string): readonly DataTableColumn<Risk>[] {
  return [
    {
      id: "origin",
      headerKey: "scheduling.risk.originId",
      cell: (row) => <span className="break-all">{row.origin}</span>,
    },
    { id: "protocol", headerKey: "scheduling.risk.protocol", cell: (row) => row.protocol || "—" },
    { id: "revision", headerKey: "scheduling.risk.revision", cell: (row) => row.revision },
    {
      id: "created_by",
      headerKey: "scheduling.risk.createdBy",
      cell: (row) => row.created_by_name || row.created_by || "—",
    },
    {
      id: "created_at",
      headerKey: "scheduling.risk.createdAt",
      cell: (row) => <time dateTime={row.created_at}>{formatTime(row.created_at)}</time>,
    },
  ];
}

export function useRiskColumns(): readonly DataTableColumn<Risk>[] {
  const { t } = useTranslation();
  const formatTime = useFormatDateTime();
  return [
    { id: "block__code", headerKey: "scheduling.risk.block", cell: (row) => row.code },
    {
      id: "category",
      headerKey: "scheduling.risk.category",
      cell: (row) => (
        <StatusPill tone={TONE[row.category]}>{t(`scheduling.risk.${row.category}`)}</StatusPill>
      ),
    },
    {
      id: "source",
      headerKey: "scheduling.risk.source",
      cell: (row) =>
        row.source === "official_import"
          ? t("scheduling.risk.sourceOfficial")
          : row.source === "company_rule"
            ? t("scheduling.risk.sourceCompany")
            : row.source,
    },
    ...provenanceColumns(formatTime),
  ];
}
