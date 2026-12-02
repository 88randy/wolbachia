import { unwrap } from "@wolbachia/api-client";
import type { ApiClient } from "@wolbachia/api-client";
import { orgScopedQueryOptions } from "../../../session/org-scoped-query";
import type { SessionIdentity } from "../../../session/org-scoped-query";

/** Biological lots bound to a quadrant: the only ones a release device can come from. */
export function bulkLotsOptions(client: ApiClient, identity: SessionIdentity) {
  return orgScopedQueryOptions(identity, {
    key: ["permits", "bulk-lots"],
    queryFn: async ({ signal }) => {
      const page = unwrap(
        await client.GET("/api/v1/lots/", { params: { query: { page_size: 100 } }, signal }),
      );
      return page.results.filter(
        (lot) => lot.quadrant !== null && lot.supply_version.is_biological,
      );
    },
  });
}
