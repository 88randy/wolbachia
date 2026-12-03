import type { TableQueryConfig } from "../data-table/table-types";

export const INTERVENTION_PAGE_SIZE = 25;

/** W32: dates in the address bar, server paging and order. */
export const INTERVENTION_TABLE: TableQueryConfig = {
  paging: "page",
  pageSize: INTERVENTION_PAGE_SIZE,
  filters: [
    {
      kind: "text",
      key: "date_from",
      labelKey: "scheduling.intervention.from",
      input: "date-from",
      dateFormat: "date",
      maxLength: 10,
    },
    {
      kind: "text",
      key: "date_to",
      labelKey: "scheduling.intervention.to",
      input: "date-to",
      dateFormat: "date",
      maxLength: 10,
    },
  ],
  sortableIds: ["date_from", "created_at"],
  supportsVoided: false,
};
