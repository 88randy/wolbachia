import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useApiClient } from "../../api/ApiClientProvider";
import { useCan } from "../../session/use-can";
import { useSessionIdentity } from "../../session/use-session-identity";
import { OPERATIONS_READ, WOLBACHIA_READ } from "../permissions";
import { compareOptions, COMPARE_METRICS, OPERATIONS_METRICS } from "./figure-query";
import { useFigureFilters } from "./use-figure-filters";
import { readW56Search, searchWith } from "./w56-search";

/** Metric, grouping and page live in the URL next to the shared period/area filters. */
export function useW56Page() {
  const client = useApiClient();
  const identity = useSessionIdentity();
  const can = useCan();
  const navigate = useNavigate();
  const { filters, change, today, search } = useFigureFilters("/dashboards/comparison");
  // Prevalence needs the Wolbachia dashboard permission; every other metric the operations one.
  const metrics = COMPARE_METRICS.filter((metric) =>
    can(metric === "prevalence" ? WOLBACHIA_READ : OPERATIONS_READ),
  );
  const { metric, group, page } = readW56Search(search, metrics);
  const request = { filters, today, metric: metric ?? OPERATIONS_METRICS[0], group, page };
  const query = useQuery({
    ...compareOptions(client, identity, request),
    enabled: identity.isSettled && metric !== undefined,
  });
  const go = (patch: Record<string, string | undefined>) => {
    void navigate({ to: "/dashboards/comparison", search: searchWith(search, patch) });
  };
  return { filters, change, metrics, metric, group, page, query, go };
}
