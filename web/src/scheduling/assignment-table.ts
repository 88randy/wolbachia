import type { TableQueryConfig } from "../data-table/table-types";
import { CENTER_FILTER } from "../centers/center-filter";
import { CENTER_LOOKUP, PERSON_LOOKUP, QUADRANT_LOOKUP } from "../lookups/lookup-sources";

export const ASSIGNMENT_PAGE_SIZE = 25;
export const ASSIGNMENT_TABLE: TableQueryConfig = {
  paging: "page",
  pageSize: ASSIGNMENT_PAGE_SIZE,
  defaultOrdering: "code",
  sortableIds: ["code", "load"],
  supportsVoided: false,
  filters: [
    { ...CENTER_FILTER, input: "lookup", lookup: CENTER_LOOKUP },
    {
      key: "code",
      kind: "text",
      labelKey: "scheduling.assign.code",
      maxLength: 50,
      input: "search",
    },
    {
      key: "courier",
      kind: "text",
      labelKey: "scheduling.plan.courier",
      maxLength: 36,
      input: "lookup",
      lookup: PERSON_LOOKUP,
    },
    {
      key: "quadrant",
      kind: "text",
      labelKey: "scheduling.assign.quadrant",
      maxLength: 36,
      input: "lookup",
      lookup: QUADRANT_LOOKUP,
    },
  ],
};

export const ASSIGNMENT_TABLE_SCOPE = { ignoredPrefixes: ["week"] };
export const ASSIGNMENT_ORDER = [
  { value: "code", label: "scheduling.assign.orderCode" },
  { value: "-code", label: "scheduling.assign.orderCodeDesc" },
  { value: "load", label: "scheduling.assign.orderLoad" },
  { value: "-load", label: "scheduling.assign.orderLoadDesc" },
] as const;
