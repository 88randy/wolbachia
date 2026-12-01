import type { TableQueryConfig } from "../data-table/table-types";
import { DRILL_PAGE_SIZE } from "./drilldown-query";

export const DRILL_TABLE: TableQueryConfig = {
  paging: "page",
  pageSize: DRILL_PAGE_SIZE,
  filters: [],
  sortableIds: [],
  supportsVoided: false,
};
