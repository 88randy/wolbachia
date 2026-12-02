import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { unwrap } from "@wolbachia/api-client";
import { useApiClient } from "../../api/ApiClientProvider";
import { orgScopedQueryOptions } from "../../session/org-scoped-query";
import { useSessionIdentity } from "../../session/use-session-identity";

export const WORK_PAGE_SIZE = 20;

/** Counts plus one server page of the shift work (W29): effective sources only. */
export function useWorkSummary(shiftId: string, page: number) {
  const client = useApiClient();
  const identity = useSessionIdentity();
  const options = orgScopedQueryOptions(identity, {
    key: ["shifts", "work-summary", shiftId, page],
    queryFn: async ({ signal }) =>
      unwrap(
        await client.GET("/api/v1/shifts/{id}/work-summary/", {
          params: { path: { id: shiftId }, query: { page, page_size: WORK_PAGE_SIZE } },
          signal,
        }),
      ),
  });
  return useQuery({ ...options, placeholderData: keepPreviousData });
}
