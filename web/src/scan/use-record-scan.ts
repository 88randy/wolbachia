import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useApiClient } from "../api/ApiClientProvider";
import { searchOptions } from "../discovery/discovery-query";
import type { SearchGroup } from "../discovery/discovery-query";
import { openRecord } from "../discovery/record-links";
import { MIN_QUERY_LENGTH, SUMMARY_PAGE_SIZE } from "../discovery/search-state";
import { useDebouncedValue } from "../discovery/use-debounced-value";
import { can } from "../session/can";
import { useMe } from "../session/use-me";
import { useSessionIdentity } from "../session/use-session-identity";
import { scannedCode } from "./scanned-code";

const DEBOUNCE_MS = 300;

export type RecordHit = SearchGroup["hits"][number];
export type ScanProblem = "notFound" | "failed";

const requestOf = (q: string) => ({
  q,
  type: undefined,
  includeVoided: false,
  page: 1,
  pageSize: SUMMARY_PAGE_SIZE,
});

/**
 * A finished code (scan, camera or Enter) opens only the record with exactly that code: a prefix
 * match (`B-120` for `B-12`) is a different record. Prefix matches stay in the typed results list.
 */
export function exactHit(hits: readonly RecordHit[], q: string): RecordHit | undefined {
  return hits.find((hit) => hit.code.toLowerCase() === q.toLowerCase());
}

type Search = ReturnType<typeof useRecordSearch>;

/** The records matching what is typed (debounced), at most five. */
function useRecordSearch(text: string) {
  const client = useApiClient();
  const identity = useSessionIdentity();
  const allowed = can(useMe(), "home.read");
  const q = useDebouncedValue(scannedCode(text), DEBOUNCE_MS);
  const isReady = allowed && q.length >= MIN_QUERY_LENGTH;
  const result = useQuery({
    ...searchOptions(client, identity, requestOf(q)),
    enabled: identity.isSettled && isReady,
  });
  const hits = isReady ? (result.data?.groups ?? []).flatMap((group) => group.hits) : [];
  return { client, identity, allowed, hits: hits.slice(0, SUMMARY_PAGE_SIZE) };
}

/** The record a finished code stands for: none without an exact match; throws when the search fails. */
async function findRecord(queryClient: QueryClient, search: Search, code: string) {
  const wanted = scannedCode(code);
  if (!search.allowed || wanted.length < MIN_QUERY_LENGTH) return undefined;
  const options = searchOptions(search.client, search.identity, requestOf(wanted));
  const found = await queryClient.query(options);
  return exactHit(
    found.groups.flatMap((group) => group.hits),
    wanted,
  );
}

/**
 * Scan mode of an area home: the records matching the typed code (at most five) and the jump to
 * one record when a code is finished (scanner + Enter, typed + Enter or the camera).
 */
export function useRecordScan(onOpened: () => void) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<ScanProblem | null>(null);
  const search = useRecordSearch(text);
  const submit = async (code: string) => {
    try {
      const hit = await findRecord(queryClient, search, code);
      if (hit === undefined) {
        setProblem("notFound");
        return;
      }
      onOpened();
      await navigate(openRecord(hit.type, hit.code));
    } catch {
      setProblem("failed");
    }
  };
  const change = (value: string) => {
    setProblem(null);
    setText(value);
  };
  return { text, change, hits: search.hits, problem, submit };
}
