import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useApiClient } from "../api/ApiClientProvider";
import { useSessionIdentity } from "../session/use-session-identity";
import { searchOptions } from "./discovery-query";
import {
  FULL_PAGE_SIZE,
  MIN_QUERY_LENGTH,
  SUMMARY_PAGE_SIZE,
  readSearchState,
  toSearchParams,
} from "./search-state";
import type { SearchState } from "./search-state";
import { useDebouncedValue } from "./use-debounced-value";

const DEBOUNCE_MS = 350;

/** The search text follows the address and vice versa (the command palette also sets it). */
function useSearchText() {
  const navigate = useNavigate();
  const state = readSearchState(useSearch({ strict: false }));
  const [draft, setDraft] = useState(state.q);
  const settled = useDebouncedValue(draft.trim(), DEBOUNCE_MS);
  const go = (next: SearchState) => {
    void navigate({ to: "/search", search: toSearchParams(next), replace: true });
  };
  useEffect(() => {
    if (settled !== state.q) go({ ...state, q: settled, page: 1 });
    // The address follows the settled text only; `state` is read at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settled]);
  useEffect(() => {
    // The address changed from outside (the command palette): show it in the field.
    if (state.q !== settled) setDraft(state.q);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.q]);
  return { state, draft, setDraft, go };
}

/** W3: the search state in the address and the grouped results of the server. */
export function useSearchPage() {
  const text = useSearchText();
  const { state } = text;
  const identity = useSessionIdentity();
  const isReady = state.q.length >= MIN_QUERY_LENGTH;
  const pageSize = state.type === undefined ? SUMMARY_PAGE_SIZE : FULL_PAGE_SIZE;
  const query = useQuery({
    ...searchOptions(useApiClient(), identity, { ...state, pageSize }),
    enabled: identity.isSettled && isReady,
  });
  const groups = (query.data?.groups ?? []).filter((group) => group.count > 0);
  const total = groups.find((group) => group.type === state.type)?.count ?? 0;
  return { ...text, isReady, query, groups, total };
}

export type SearchPageModel = ReturnType<typeof useSearchPage>;
