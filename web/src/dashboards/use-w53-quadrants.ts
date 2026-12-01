import { useQuery } from "@tanstack/react-query";
import { useApiClient } from "../api/ApiClientProvider";
import { useCan } from "../session/use-can";
import { useSessionIdentity } from "../session/use-session-identity";
import { w53QuadrantsOptions } from "./w53-quadrants-query";

/** The names-only endpoint accepts either lookup or full quadrant read authority. */
export function useW53Quadrants(center: string) {
  const client = useApiClient();
  const identity = useSessionIdentity();
  const can = useCan();
  const canRead = can("quadrant.lookup") || can("quadrant.read");
  const query = useQuery({
    ...w53QuadrantsOptions(client, identity, center),
    enabled: identity.isSettled && canRead,
  });
  return { canRead, choices: query.data ?? [] };
}
