import { unwrap } from "@wolbachia/api-client";
import type { ApiClient } from "@wolbachia/api-client";
import { readOptions } from "./domain.ts";
import type { CommunityOptions } from "./types.ts";

const ZONE_PAGE_SIZE = 100;
const MAX_ZONE_PAGES = 20;
const REQUEST_TIMEOUT_MS = 30_000;

/** Only the blocks this user may register activity in; the server scopes every page. */
async function downloadZones(client: ApiClient): Promise<readonly unknown[]> {
  const zones: unknown[] = [];
  for (let page = 1; page <= MAX_ZONE_PAGES; page++) {
    const result = unwrap(
      await client.GET("/api/v1/community-activities/zone-options/", {
        params: { query: { action: "create", page_size: ZONE_PAGE_SIZE, page } },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      }),
    );
    zones.push(...result.results);
    if (result.next === null) break;
  }
  return zones;
}

/**
 * The offline copy the form works from: activity types and rules version from the snapshots every
 * phone downloads, plus the blocks the courier may use. The event carries both versions.
 */
export async function downloadCommunityOptions(client: ApiClient): Promise<CommunityOptions> {
  const signal = () => AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  const catalog: unknown = unwrap(await client.GET("/api/v1/field/catalog/", { signal: signal() }));
  const rules: unknown = unwrap(await client.GET("/api/v1/field/rules/", { signal: signal() }));
  return readOptions({ catalog, rules, zones: await downloadZones(client) });
}
