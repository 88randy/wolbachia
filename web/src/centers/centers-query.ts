import { unwrap } from "@wolbachia/api-client";
import type { ApiClient } from "@wolbachia/api-client";
import { orgScopedQueryOptions } from "../session/org-scoped-query";
import type { SessionIdentity } from "../session/org-scoped-query";
const PAGE_SIZE = 200;
/** Centers change rarely: a picker reuses them for five minutes. */
const CENTERS_STALE_TIME_MS = 300_000;
/** Read every server page of this bounded picker; do not mistake a partial page for a revoked id. */
export function centersOptions(client: ApiClient, identity: SessionIdentity) {
  const options = orgScopedQueryOptions(identity, {
    key: ["centers"],
    placeholderAcrossCenters: true,
    queryFn: async ({ signal }) => {
      const centers = [];
      let page = 1;
      for (;;) {
        const answer = unwrap(
          await client.GET("/api/v1/centers/", {
            params: { query: { page, page_size: PAGE_SIZE } },
            signal,
          }),
        );
        centers.push(...answer.results);
        if (!answer.next) return centers;
        page += 1;
      }
    },
  });
  return { ...options, staleTime: CENTERS_STALE_TIME_MS };
}
