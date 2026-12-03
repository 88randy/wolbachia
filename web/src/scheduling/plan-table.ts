import type { TableQueryConfig } from "../data-table/table-types";
import { CENTER_FILTER } from "../centers/center-filter";
import { CENTER_LOOKUP, PERSON_LOOKUP, QUADRANT_LOOKUP } from "../lookups/lookup-sources";

export const PLAN_PAGE_SIZE = 25;
export const PLAN_TABLE: TableQueryConfig = {
  paging: "page",
  pageSize: PLAN_PAGE_SIZE,
  supportsVoided: false,
  sortableIds: [],
  filters: [
    { ...CENTER_FILTER, input: "lookup", lookup: CENTER_LOOKUP },
    {
      kind: "text",
      key: "code",
      labelKey: "scheduling.plan.taskCode",
      input: "search",
      maxLength: 100,
    },
    {
      kind: "text",
      key: "courier",
      labelKey: "scheduling.plan.courier",
      input: "lookup",
      lookup: PERSON_LOOKUP,
      maxLength: 36,
    },
    {
      kind: "text",
      key: "quadrant",
      labelKey: "scheduling.assign.quadrant",
      input: "lookup",
      lookup: QUADRANT_LOOKUP,
      maxLength: 36,
    },
  ],
};
export const PLAN_TABLE_SCOPE = { ignoredPrefixes: ["week", "day"] };
