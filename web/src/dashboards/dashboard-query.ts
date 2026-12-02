import { unwrap } from "@wolbachia/api-client";
import type { ApiClient, Schemas } from "@wolbachia/api-client";
import { orgScopedQueryOptions } from "../session/org-scoped-query";
import type { SessionIdentity } from "../session/org-scoped-query";

export type Dashboard = Schemas["Dashboard"];
/** Quadrants of the chosen center (all when none), for the filter picker. */
export function quadrantChoicesOptions(
  client: ApiClient,
  identity: SessionIdentity,
  center: string,
) {
  return orgScopedQueryOptions(identity, {
    key: ["analytics", "quadrant-choices", center],
    queryFn: async ({ signal }) => {
      const answer = unwrap(
        await client.GET("/api/v1/lookups/quadrants/", {
          params: {
            query: { page_size: 100, ordering: "code", ...(center === "" ? {} : { center }) },
          },
          signal,
        }),
      );
      return answer.results.map((quadrant) => ({ value: quadrant.id, label: quadrant.code }));
    },
  });
}
