import type { TFunction } from "i18next";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { PEEK_PARAM } from "../../data-table/table-state";
import type { DataTableColumn } from "../../data-table/table-types";
import { useFormatDateTime } from "../../format/use-format-date-time";
import { maxGpsAccuracy } from "./permit-requirements";
import type { PermitType } from "./permits-query";

/** The requirement, read from the type's own JSON. */
export function permitTypeRequirement(row: PermitType, t: TFunction): string {
  const meters = maxGpsAccuracy(row.requirements);
  return meters === null
    ? t("permits.types.requirementUnknown")
    : t("permits.types.requirement", { meters });
}

/** Columns of the permit types table; the code opens the quick view (a type has no page). */
export function usePermitTypeColumns(): readonly DataTableColumn<PermitType>[] {
  const { t } = useTranslation();
  const formatDateTime = useFormatDateTime();
  return useMemo(
    () => [
      {
        id: "code",
        headerKey: "permits.types.columnCode",
        cell: (row) => <span className="font-mono whitespace-nowrap">{row.code}</span>,
        link: (row) => ({
          to: ".",
          search: (previous) => ({ ...previous, [PEEK_PARAM]: row.code }),
        }),
      },
      { id: "name", headerKey: "permits.types.columnName", cell: (row) => row.name },
      {
        id: "requirement",
        headerKey: "permits.types.columnRequirement",
        cell: (row) => permitTypeRequirement(row, t),
      },
      {
        id: "created_at",
        headerKey: "permits.types.columnCreated",
        cell: (row) => formatDateTime(row.created_at),
      },
    ],
    [t, formatDateTime],
  );
}
