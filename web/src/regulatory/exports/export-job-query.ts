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

export type ExportRevision = Schemas["ExportRevision"];
export type ExportPreview = Schemas["ExportPreview"];

/** Original and revised exports of the job's chain, oldest first (revision 1 is the original). */
export function exportRevisionsOptions({ client, identity }: RegScope, jobId: string) {
  return orgScopedQueryOptions(identity, {
    key: ["regulatory", "export-job", jobId, "revisions"],
    queryFn: async ({ signal }) =>
      unwrap(
        await client.GET("/api/v1/export-jobs/{id}/revisions/", {
          params: { path: { id: jobId } },
          signal,
        }),
      ),
  });
}

/** The first rows of a ready file. Asked only for a ready job: other states have their own error. */
export function exportPreviewOptions({ client, identity }: RegScope, jobId: string) {
  return orgScopedQueryOptions(identity, {
    key: ["regulatory", "export-job", jobId, "preview"],
    queryFn: async ({ signal }) =>
      unwrap(
        await client.GET("/api/v1/export-jobs/{id}/preview/", {
          params: { path: { id: jobId } },
          signal,
        }),
      ),
  });
}

export interface RevisionStarted {
  job_id: string;
  status_url: string;
}

function revisionStartedOf(body: unknown): RevisionStarted {
  const candidate = body as Partial<RevisionStarted> | null;
  if (typeof candidate?.job_id !== "string") throw new TypeError("The revision answer has no job.");
  return { job_id: candidate.job_id, status_url: candidate.status_url ?? "" };
}

/**
 * Creates a revision (202). The generated schema still omits this action's body and its 202
 * answer (an `extend_schema` gap in the backend, reported in the PR), so the call is cast once
 * here and the answer is narrowed instead of trusted. Drop the cast when the schema is fixed.
 */
export async function reviseExport(
  { client }: RegScope,
  jobId: string,
  reason: string,
): Promise<RevisionStarted> {
  const init = { params: { path: { id: jobId } }, body: { reason } } as never;
  return revisionStartedOf(unwrap(await client.POST("/api/v1/export-jobs/{id}/revisions/", init)));
}
