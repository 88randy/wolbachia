import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useApiClient } from "../api/ApiClientProvider";
import { useOrganizationTimeZone } from "../format/use-time-zone";
import { useMe } from "../session/use-me";
import { useSessionIdentity } from "../session/use-session-identity";
import { w53Options } from "./w53-query";
import { currentW53Week, readW53Filters, w53Search } from "./w53-state";
import type { W53Filters } from "./w53-state";

/** The address owns the W53 cohort; filter navigation creates a restorable history entry. */
export function useW53Page() {
  const client = useApiClient();
  const identity = useSessionIdentity();
  const timeZone = useOrganizationTimeZone();
  const convention = useMe().organization?.epi_week ?? "iso";
  const search = useSearch({ strict: false });
  const navigate = useNavigate();
  const filters = readW53Filters(search, currentW53Week(timeZone, convention));
  const query = useQuery(w53Options(client, identity, filters));
  const change = (next: W53Filters) => {
    void navigate({ to: "/dashboards/entomology", search: w53Search(next) });
  };
  return { query, filters, change };
}
