import { useQuery } from "@tanstack/react-query";
import { ApiError, unwrap } from "@wolbachia/api-client";
import type { ApiClient, Schemas } from "@wolbachia/api-client";
import { useApiClient } from "../api/ApiClientProvider";
import { orgScopedQueryOptions } from "../session/org-scoped-query";
import { useSessionIdentity } from "../session/use-session-identity";

async function readOwners(
  client: ApiClient,
  input: { week: string; codes: string[] },
  signal: AbortSignal,
) {
  const tasks: Schemas["Task"][] = [];
  for (const code of input.codes) {
    const page = unwrap(
      await client.GET("/api/v1/schedule/", {
        params: { query: { week: input.week, code, page_size: 1 } },
        signal,
      }),
    );
    tasks.push(...page.results);
  }
  return tasks;
}

/** Exact scoped code lookups find moved tasks even after they leave the source courier's page. */
export function useReassignmentConflict(input: {
  week: string;
  attempted: readonly Schemas["Task"][];
  error: unknown;
}) {
  const client = useApiClient();
  const identity = useSessionIdentity();
  const hasConflict = input.error instanceof ApiError && input.error.status === 409;
  const codes = input.attempted.map((task) => task.code);
  const options = orgScopedQueryOptions(identity, {
    key: ["schedule", "conflict", input.week, codes],
    keepPlaceholder: false,
    queryFn: ({ signal }) => readOwners(client, { week: input.week, codes }, signal),
  });
  const query = useQuery({
    ...options,
    enabled: options.enabled && hasConflict && codes.length > 0,
  });
  return { hasConflict, query };
}
