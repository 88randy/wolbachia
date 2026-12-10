import { useQuery } from "@tanstack/react-query";
import { unwrap } from "@wolbachia/api-client";
import { readHome } from "../../portal/portal-data";
import { orgScopedQueryOptions } from "../../session/org-scoped-query";
import { useRegScope } from "../use-reg-list";

/**
 * The public home as the SAVED configuration shows it, even while the portal is off
 * (`?preview=1`, only for a session with `portal.manage`). Read only: it writes no receipts.
 * Keyed under "regulatory" so a save refreshes it.
 */
export function usePortalPreview(slug: string) {
  const { client, identity } = useRegScope();
  return useQuery({
    ...orgScopedQueryOptions(identity, {
      key: ["regulatory", "portal-preview", slug],
      queryFn: async ({ signal }) =>
        readHome(
          unwrap(
            await client.GET("/api/v1/portal/{org_slug}/", {
              params: { path: { org_slug: slug }, query: { preview: "1" } },
              signal,
            }),
          ),
        ),
    }),
    enabled: identity.isSettled && slug !== "",
    retry: false,
  });
}
