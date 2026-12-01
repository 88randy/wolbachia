import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useApiClient } from "../../api/ApiClientProvider";
import { useOrganizationTimeZone } from "../../format/use-time-zone";
import { useSessionIdentity } from "../../session/use-session-identity";
import { localToday, readDashboardFilters, toDashboardSearch } from "../dashboard-filters";
import type { DashboardFilters } from "../dashboard-filters";
import { prevalenceOptions } from "./prevalence-query";

export const W54_PERIOD = "12w";

/** Inclusive organization-local dates select the cohort; epi week labels come only from API. */
export function useW54Page() {
  const client = useApiClient();
  const identity = useSessionIdentity();
  const timeZone = useOrganizationTimeZone();
  const search = useSearch({ strict: false });
  const navigate = useNavigate();
  const filters = readDashboardFilters(search, W54_PERIOD);
  const query = useQuery(
    prevalenceOptions(client, identity, { filters, today: localToday(timeZone) }),
  );
  const change = (next: DashboardFilters) => {
    void navigate({ to: "/dashboards/prevalence", search: toDashboardSearch(next, W54_PERIOD) });
  };
  return { query, filters, change };
}
