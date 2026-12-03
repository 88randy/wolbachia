import { unwrap } from "@wolbachia/api-client";
import type { Schemas } from "@wolbachia/api-client";
import { orgScopedQueryOptions } from "../../session/org-scoped-query";
import type { RegScope } from "../reg-queries";

export type ExportJob = Schemas["ExportJob"];

const FIRST_POLL_MS = 2000;
const MAX_POLL_MS = 15_000;
const BACKOFF = 1.5;

/** Polls while the job is queued or running, slower each time; terminal states stop it. */
export function exportJobPollInterval(status: string | undefined, updates: number): number | false {
  if (status !== undefined && status !== "queued" && status !== "running") return false;
  return Math.min(MAX_POLL_MS, FIRST_POLL_MS * BACKOFF ** Math.max(0, updates - 1));
}

/** Progress of a large export. The observer owns the timer, so leaving the screen stops it. */
export function exportJobOptions({ client, identity }: RegScope, jobId: string) {
  const options = orgScopedQueryOptions(identity, {
    key: ["regulatory", "export-job", jobId],
    queryFn: async ({ signal }) =>
      unwrap(
        await client.GET("/api/v1/export-jobs/{id}/", {
          params: { path: { id: jobId } },
          signal,
        }),
      ),
  });
  return {
    ...options,
    refetchInterval: (query: {
      state: { data?: ExportJob; dataUpdateCount: number; status: string };
    }) =>
      query.state.status === "error"
        ? false
        : exportJobPollInterval(query.state.data?.status, query.state.dataUpdateCount),
  };
}
