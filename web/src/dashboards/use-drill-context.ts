import { useQuery } from "@tanstack/react-query";
import { useParams, useSearch } from "@tanstack/react-router";
import { useApiClient } from "../api/ApiClientProvider";
import { useOrganizationTimeZone } from "../format/use-time-zone";
import { useMe } from "../session/use-me";
import { useSessionIdentity } from "../session/use-session-identity";
import { localToday } from "./dashboard-filters";
import { drillBlockOptions, drillPointsOptions } from "./drilldown-query";
import { epiWeekOf } from "./epi-week";

/** Use the organization's convention even at UTC/year boundaries. */
export function useDrillWeek() {
  const search = useSearch({ strict: false });
  const organization = useMe().organization;
  const timeZone = useOrganizationTimeZone();
  const current = epiWeekOf(
    localToday(timeZone),
    organization?.epi_week === "iso" ? "iso" : "mmwr",
  );
  const fallback = current
    ? `${String(current.year)}-W${String(current.week).padStart(2, "0")}`
    : "";
  return search["week"] ?? fallback;
}

/** Resolve route identities in order; dependent queries never consume an earlier route's rows. */
export function useDrillContext() {
  const { blockCode = "" } = useParams({ strict: false });
  const search = useSearch({ strict: false });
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
