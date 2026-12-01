import type { TableQueryConfig } from "../data-table/table-types";
import { QUADRANT_LOOKUP } from "../lookups/lookup-sources";

export const RISK_PAGE_SIZE = 25;

/** Risk categories of one week: server paging only, the week itself lives in the address bar. */
export const RISK_TABLE: TableQueryConfig = {
  paging: "page",
  pageSize: RISK_PAGE_SIZE,
  filters: [
    {
      kind: "text",
      key: "code",
      labelKey: "scheduling.risk.blockSearch",
      input: "search",
      maxLength: 50,
    },
    {
      kind: "text",
      key: "block",
      labelKey: "scheduling.risk.blockFilter",
      input: "hidden",
      maxLength: 36,
    },
    {
      kind: "text",
      key: "quadrant",
      labelKey: "scheduling.risk.quadrantFilter",
      input: "lookup",
      lookup: QUADRANT_LOOKUP,
      maxLength: 36,
    },
  ],
  sortableIds: ["block__code", "category", "created_at"],
  supportsVoided: false,
};

export const RISK_TABLE_SCOPE = { ignoredPrefixes: ["week"] };
