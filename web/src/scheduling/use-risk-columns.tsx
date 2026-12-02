import { StatusBadge } from "@/components/kit/StatusBadge";
import type { Schemas } from "@wolbachia/api-client";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import type { DataTableColumn } from "../data-table/table-types";
import { useFormatDateTime } from "../format/use-format-date-time";

type Risk = Schemas["Risk"];

/** Where the category comes from, in plain words (unknown sources stay as sent). */
export function riskSourceLabel(row: Risk, t: TFunction): string {
  if (row.source === "official_import") return t("scheduling.risk.sourceOfficial");
  if (row.source === "company_rule") return t("scheduling.risk.sourceCompany");
  return row.source;
}

export const riskAuthor = (row: Risk) => row.created_by_name || row.created_by || "—";

function provenanceColumns(formatTime: (iso: string) => string): readonly DataTableColumn<Risk>[] {
  return [
    { id: "protocol", headerKey: "scheduling.risk.protocol", cell: (row) => row.protocol || "—" },
    { id: "revision", headerKey: "scheduling.risk.revision", cell: (row) => row.revision },
    { id: "created_by", headerKey: "scheduling.risk.createdBy", cell: riskAuthor },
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
      cell: (row) => <StatusBadge domain="risk" state={row.category} />,
    },
    { id: "source", headerKey: "scheduling.risk.source", cell: (row) => riskSourceLabel(row, t) },
    ...provenanceColumns(formatTime),
  ];
}
