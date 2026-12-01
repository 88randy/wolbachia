import { useState } from "react";
import { FILTER_DEBOUNCE_MS } from "../../../data-table/use-debounced-filter";
import { useDebouncedValue } from "../../../discovery/use-debounced-value";

/** A page belongs to one route and settled search, before any query can start. */
export function usePreparationFilter(context: string) {
  const [draftSearch, setSearch] = useState("");
  const search = useDebouncedValue(draftSearch.trim(), FILTER_DEBOUNCE_MS);
  const key = JSON.stringify([context, search]);
  const [pagination, setPagination] = useState({ key, page: 1 });
  if (pagination.key !== key) setPagination({ key, page: 1 });
  const filter = { search, page: pagination.key === key ? pagination.page : 1 };
  const setPage = (page: number) => {
    setPagination({ key, page });
  };
  return { filter, setSearch, setPage };
}
