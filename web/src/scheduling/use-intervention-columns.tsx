import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { Schemas } from "@wolbachia/api-client";
import { useApiClient } from "../api/ApiClientProvider";
import { PEEK_PARAM } from "../data-table/table-state";
import type { DataTableColumn } from "../data-table/table-types";
import { useFormatCalendarDate, useFormatNumber } from "../format/use-formatters";
import { useSessionIdentity } from "../session/use-session-identity";
import { interventionTypesOptions } from "./scheduling-queries";

export type Intervention = Schemas["Intervention"];

/** The type label (catalog), plus the free text of "Other (specify)". */
export function useInterventionType(): (row: Intervention) => string {
  const types = useQuery(interventionTypesOptions(useApiClient(), useSessionIdentity())).data;
  return (row) => {
    const label = types?.find((item) => item.id === row.type)?.label_es ?? row.type_code;
    return row.other_text ? `${label}: ${row.other_text}` : label;
  };
}

export function useInterventionRange(): (row: Intervention) => string {
  const { t } = useTranslation();
  const formatDay = useFormatCalendarDate();
  return (row) =>
    t("scheduling.intervention.range", {
      from: formatDay(row.date_from),
      to: formatDay(row.date_to),
    });
}

/**
 * W32 columns. Interventions have no human code, so the type opens the quick view by id. The block
 * count is plain: no block list filters by intervention yet and blocks come as ids (API gap).
 */
export function useInterventionColumns(): readonly DataTableColumn<Intervention>[] {
  const formatNumber = useFormatNumber();
  const typeName = useInterventionType();
  return [
    {
      id: "type",
      headerKey: "scheduling.intervention.type",
      cell: typeName,
      link: (row) => ({ to: ".", search: (previous) => ({ ...previous, [PEEK_PARAM]: row.id }) }),
    },
    { id: "product", headerKey: "scheduling.intervention.product", cell: (row) => row.product },
    { id: "source", headerKey: "scheduling.intervention.institution", cell: (row) => row.source },
    {
      id: "blocks",
      headerKey: "scheduling.intervention.blocksColumn",
      align: "end",
      cell: (row) => formatNumber(row.blocks.length),
    },
    { id: "date_from", headerKey: "scheduling.intervention.dates", cell: useInterventionRange() },
  ];
}
