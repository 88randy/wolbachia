import { useQuery } from "@tanstack/react-query";
import { useSearch } from "@tanstack/react-router";
import { useApiClient } from "../api/ApiClientProvider";
import { useOrganizationTimeZone } from "../format/use-time-zone";
import { useMe } from "../session/use-me";
import { useSessionIdentity } from "../session/use-session-identity";
import { drillBlockOptions, drillPointsOptions } from "./drilldown-query";
import { currentW53Week } from "./w53-state";

/** Use the organization's convention even at UTC/year boundaries. */
export function useDrillWeek() {
  const search = useSearch({ strict: false });
  const organization = useMe().organization;
  const timeZone = useOrganizationTimeZone();
  return search["week"] ?? currentW53Week(timeZone, organization?.epi_week ?? "iso");
}

/**
 * The side panel's block (`?peek=<block code>`), point and reading, resolved in order; dependent
 * queries never consume an earlier selection's rows.
 */
export function useDrillContext() {
  const search = useSearch({ strict: false });
  const blockCode = search["peek"] ?? "";
  const scope = { client: useApiClient(), identity: useSessionIdentity() };
  const week = useDrillWeek();
  const block = useQuery(drillBlockOptions(scope, blockCode));
  const pointCode = search["point"] ?? "";
  const point = useQuery({
    ...drillPointsOptions(scope, { block: block.data?.id ?? "", code: pointCode, page: 1 }),
    enabled: scope.identity.isSettled && Boolean(block.data && pointCode),
  });
  return { scope, week, blockCode, block, pointCode, point, reading: search["reading"] ?? "" };
}
