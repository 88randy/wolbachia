import { useQueries } from "@tanstack/react-query";
import type { UseQueryResult } from "@tanstack/react-query";
import { useApiClient } from "../api/ApiClientProvider";
import { centerQuery } from "../centers/center-filter";
import { orgScopedQueryOptions } from "../session/org-scoped-query";
import { useSessionIdentity } from "../session/use-session-identity";
import type { ReadContext } from "./area-def";

interface Read<T> {
  key: string;
  read: (context: ReadContext) => Promise<T>;
}

/**
 * The reads of one area home, all org-scoped and filtered by the active center, each its own
 * query: one failed source never breaks the others. Results come back keyed by `read.key`.
 */
export function useAreaReads<T>(area: string, reads: readonly Read<T>[]) {
  const client = useApiClient();
  const identity = useSessionIdentity();
  const results = useQueries({
    queries: reads.map((entry) =>
      orgScopedQueryOptions(identity, {
        key: ["area-home", area, entry.key],
        queryFn: ({ signal }) => entry.read({ client, signal, center: centerQuery(identity) }),
      }),
    ),
  });
  return new Map<string, UseQueryResult<T>>(
    reads.map((entry, index) => [entry.key, results[index] as UseQueryResult<T>]),
  );
}
