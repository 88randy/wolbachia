import { useTranslation } from "react-i18next";
import { StatusBadge } from "../../components/kit/StatusBadge";
import type { DataTableColumn } from "../../data-table/table-types";
import { useFormatValidityEnd } from "../../format/use-format-date-time";
import { useFormatDate } from "../../format/use-formatters";
import type { ApiKeyRow } from "./api-keys-queries";

/** Status, with the revocation reason as a muted second line. */
function KeyStatus({ row }: { row: ApiKeyRow }) {
  const { t } = useTranslation();
  return (
    <span className="flex flex-col items-start gap-0.5">
      <StatusBadge domain="apiKey" state={row.status} />
      {row.revoke_reason && (
        <span className="text-caption text-ink-2">
          {t("apiKeys.revokedReason", { reason: row.revoke_reason })}
        </span>
      )}
    </span>
  );
}

function useScopeColumns(): DataTableColumn<ApiKeyRow>[] {
  const { t } = useTranslation();
  return [
    {
      id: "institution",
      headerKey: "apiKeys.col.institution",
      cell: (row) => <span className="font-semibold">{row.institution}</span>,
    },
    {
      id: "scope",
      headerKey: "apiKeys.col.scope",
      cell: (row) =>
        `${row.center_name} · ${(row.quadrant_code as string | null) ?? t("apiKeys.allQuadrants")}`,
    },
    {
      id: "endpoints",
      headerKey: "apiKeys.col.endpoints",
      cell: (row) =>
        (row.endpoints as string[])
          .map((code) => t(`apiKeys.endpoint.${code as "coverage"}`))
          .join(" · "),
    },
  ];
}

/** W66 columns: who holds the key, what it reaches, its limit, validity, status and author. */
export function useApiKeyColumns(): DataTableColumn<ApiKeyRow>[] {
  const { t } = useTranslation();
  const formatDay = useFormatDate();
  const formatEnd = useFormatValidityEnd();
  return [
    ...useScopeColumns(),
    {
      id: "limit",
      headerKey: "apiKeys.col.limit",
      align: "end",
      cell: (row) => t("apiKeys.limitPerDay", { count: row.rate_limit_per_day }),
    },
    {
      id: "validity",
      headerKey: "apiKeys.col.validity",
      cell: (row) =>
        t("apiKeys.validity", { from: formatDay(row.valid_from), to: formatEnd(row.valid_until) }),
    },
    { id: "status", headerKey: "apiKeys.col.status", cell: (row) => <KeyStatus row={row} /> },
    {
      id: "author",
      headerKey: "apiKeys.col.author",
      cell: (row) => row.created_by_name ?? t("apiKeys.system"),
    },
  ];
}
