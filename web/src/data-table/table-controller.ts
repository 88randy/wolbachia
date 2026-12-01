import {
  nextOrdering,
  patchForClearFilters,
  patchForCursor,
  patchForFilter,
  patchForIgnored,
  patchForIncludeVoided,
  patchForPage,
  patchForSort,
} from "./table-state";
import type {
  ParsedTableState,
  SearchPatch,
  TableController,
  TableQueryConfig,
  TableState,
} from "./table-types";

type Go = (patch: SearchPatch) => void;

const isLocked = (config: TableQueryConfig, key: string) =>
  config.filters.some((filter) => filter.key === key && filter.locked === true);
type PagingActions = Pick<TableController, "goToPage" | "goToCursor">;

function pagingActions(go: Go): PagingActions {
  return {
    goToPage: (page) => {
      go(patchForPage(page));
    },
    goToCursor: (cursor) => {
      go(patchForCursor(cursor));
    },
  };
}

function orderingActions(go: Go, state: TableState, defaultOrdering: string | undefined) {
  return {
    toggleSort: (columnId: string) => {
      go(patchForSort(nextOrdering(state.sort, columnId, defaultOrdering)));
    },
    setOrdering: (ordering: string | undefined) => {
      go(patchForSort(ordering));
    },
  };
}

/** A locked filter can be changed to another value but never emptied. */
function filterActions(config: TableQueryConfig, go: Go) {
  return {
    setFilter: (key: string, value: string | undefined) => {
      if (value === undefined && isLocked(config, key)) return;
      go(patchForFilter(key, value));
    },
    setFilters: (patch: SearchPatch) => {
      const kept = Object.entries(patch).filter(
        ([key, value]) => value !== undefined || !isLocked(config, key),
      );
      go({ ...patchForFilter("page", undefined), ...Object.fromEntries(kept) });
    },
    clearFilters: () => {
      go(patchForClearFilters(config));
    },
  };
}

/**
 * The state read from the URL plus one action per thing the user can change. Every action is a
 * patch of the address (`go`), so what the table shows is always what the URL says.
 */
export function buildTableController(
  config: TableQueryConfig,
  { state, ignored }: ParsedTableState,
  go: Go,
): TableController {
  return {
    ...pagingActions(go),
    ...orderingActions(go, state, config.defaultOrdering),
    config,
    state,
    ignored,
    hasActiveFilters: Object.keys(state.filters).some((key) => !isLocked(config, key)),
    ...filterActions(config, go),
    setIncludeVoided: (include) => {
      go(patchForIncludeVoided(include));
    },
    dropIgnored: () => {
      go(patchForIgnored(ignored));
    },
  };
}
