import { unwrap } from "@wolbachia/api-client";
import type { ApiClient, Schemas } from "@wolbachia/api-client";
import { orgScopedQueryOptions } from "../../session/org-scoped-query";
import type { SessionIdentity } from "../../session/org-scoped-query";
import { pointInZone } from "./zone";

export type ReleasePoint = Schemas["ReleasePoint"];
export type CourierOption = Schemas["UserLookup"];

const PAGE_SIZE = 200;

/** Release points of the permit quadrant that lie inside its current zone (server list, UI filter). */
export function planChoicesOptions(
  client: ApiClient,
  identity: SessionIdentity,
  permit: { quadrant: string; center: string; geometry: unknown },
) {
  return orgScopedQueryOptions(identity, {
    key: ["permits", "plan-choices", permit.quadrant],
    queryFn: async ({ signal }) => {
      const [points, couriers] = await Promise.all([
        client.GET("/api/v1/release-points/", {
          params: { query: { quadrant: permit.quadrant, page: 1, page_size: PAGE_SIZE } },
          signal,
        }),
        client.GET("/api/v1/lookups/users/", {
          params: { query: { center: permit.center, page: 1, page_size: PAGE_SIZE } },
          signal,
        }),
      ]);
      return {
        points: unwrap(points).results.filter((point) => {
          const location = point.current_version?.location;
          return location !== undefined && pointInZone(permit.geometry, location);
        }),
        couriers: unwrap(couriers).results.filter((person) => person.is_courier),
      };
    },
  });
}
