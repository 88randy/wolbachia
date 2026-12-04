import { unwrap } from "@wolbachia/api-client";
import type { ApiClient } from "@wolbachia/api-client";
import { orgScopedInfiniteQueryOptions } from "../session/org-scoped-query";
import type { SessionIdentity } from "../session/org-scoped-query";

export const HISTORY_PAGE_SIZE = 10;

/** Assignment versions of one quadrant, newest first, one server page at a time. */
export function assignmentHistoryOptions(
  client: ApiClient,
  identity: SessionIdentity,
  quadrant: string,
) {
  return orgScopedInfiniteQueryOptions(identity, {
    key: ["assignments", "history", quadrant],
    initialPageParam: 1,
    queryFn: async ({ signal, pageParam }) =>
      unwrap(
        await client.GET("/api/v1/quadrant-assignments/history/", {
          params: { query: { quadrant, page: pageParam, page_size: HISTORY_PAGE_SIZE } },
          signal,
        }),
      ),
    getNextPageParam: (last, _pages, page) => (last.next ? page + 1 : undefined),
  });
}
