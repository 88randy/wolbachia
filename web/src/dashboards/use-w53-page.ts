import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useApiClient } from "../api/ApiClientProvider";
import { useOrganizationTimeZone } from "../format/use-time-zone";
import { useCan } from "../session/use-can";
import { useMe } from "../session/use-me";
import { useSessionIdentity } from "../session/use-session-identity";
import { w53Options } from "./w53-query";
import { currentW53Week, readW53Filters, w53Search } from "./w53-state";
import type { W53Filters, W53Group } from "./w53-state";

/** The address owns the W53 cohort; filter navigation creates a restorable history entry. */
export function useW53Page() {
  const client = useApiClient();
  const identity = useSessionIdentity();
  const timeZone = useOrganizationTimeZone();
  const convention = useMe().organization?.epi_week ?? "iso";
  const search = useSearch({ strict: false });
  const navigate = useNavigate();
  // Breaking down by center follows the same `/me` permission as the center filter.
  const groups: W53Group[] = useCan()("center.read") ? ["quadrant", "center"] : ["quadrant"];
  const read = readW53Filters(search, currentW53Week(timeZone, convention));
  const filters = groups.includes(read.groupBy) ? read : { ...read, groupBy: "quadrant" as const };
  const query = useQuery(w53Options(client, identity, filters));
  const change = (next: W53Filters) => {
    void navigate({ to: "/dashboards/entomology", search: w53Search(next) });
  };
  return { query, filters, change, groups };
}
