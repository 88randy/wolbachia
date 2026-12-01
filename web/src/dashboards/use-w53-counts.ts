import { useQuery } from "@tanstack/react-query";
import { useSearch } from "@tanstack/react-router";
import { useApiClient } from "../api/ApiClientProvider";
import { useTableUrlState } from "../data-table/use-table-url-state";
import { useSessionIdentity } from "../session/use-session-identity";
import { drillCountsOptions } from "./drilldown-query";
import { DRILL_TABLE } from "./drilldown-table";
import { DRILL_URL_SCOPE } from "./drilldown-search";
import { useDrillWeek } from "./use-drill-context";

/** Only server-supported figure filters reach the laboratory list. */
export function useW53Counts() {
  const search = useSearch({ strict: false });
  const scope = { client: useApiClient(), identity: useSessionIdentity() };
  const week = useDrillWeek();
  const controller = useTableUrlState(DRILL_TABLE, DRILL_URL_SCOPE);
  const query = useQuery(
    drillCountsOptions(scope, {
      week,
      page: controller.state.page,
      code: search["code"],
      point: search["point"],
      center: search["center"],
      quadrant: search["quadrant"],
    }),
  );
  return { search, week, controller, query };
}
