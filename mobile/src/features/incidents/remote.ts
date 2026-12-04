import { unwrap } from "@wolbachia/api-client";
import type { ApiClient, Schemas } from "@wolbachia/api-client";

import { createScopedApiClient } from "../../api/create-scoped-api-client.ts";
import type { MobileApiClientOptions } from "../../api/create-api-client.ts";
import type { CredentialStore } from "../../auth/credential-store.ts";
import { RemoteSessionEnded } from "../../auth/session-requests.ts";
import type { ApiAnswer, SessionRequests } from "../../auth/session-requests.ts";
import type { TokenStore } from "../../auth/token-store.ts";
import { SYNC_REQUEST_TIMEOUT_MS } from "../../sync/sync-transport.ts";

const FIRST_PAGE = 1;
const PAGE_SIZE = 100;

interface Dependencies {
  readonly tokens: TokenStore & Pick<CredentialStore, "getSnapshot">;
  readonly requests: SessionRequests;
  readonly fetch?: MobileApiClientOptions["fetch"];
}

export interface IncidentRemote {
  readonly readTypes: () => Promise<Schemas["IncidentType"][]>;
  /** Every own incident: follows the cursor until the server reports no next page. */
  readonly readMine: () => Promise<Schemas["OwnIncident"][]>;
  /** Advance the server read cursor; the answer is the stored (monotonic) value. */
  readonly markRead: (incidentId: string, revision: number) => Promise<number>;
}

async function request<Answer extends ApiAnswer>(
  deps: Dependencies,
  call: (client: ApiClient, signal: AbortSignal) => Promise<Answer>,
): Promise<Answer> {
  const session = deps.tokens.getSnapshot();
  const client = createScopedApiClient(deps);
  const answer = await deps.requests.run(() =>
    call(client, AbortSignal.timeout(SYNC_REQUEST_TIMEOUT_MS)),
  );
  const current = deps.tokens.getSnapshot();
  if (
    current.status !== "active" ||
    current.sessionId !== session.sessionId ||
    current.origin !== session.origin
  )
    throw new RemoteSessionEnded();
  return answer;
}

async function readTypes(deps: Dependencies): Promise<Schemas["IncidentType"][]> {
  const page = unwrap(
    await request(deps, (client, signal) =>
      client.GET("/api/v1/incident-types/", {
        params: { query: { reportable: "true", page: FIRST_PAGE, page_size: PAGE_SIZE } },
        signal,
      }),
    ),
  );
  return page.results;
}

// Each page names the next one. React Native's URL lacks searchParams, so read the one parameter.
const MAX_PAGES = 1000;
function nextCursor(next: string | null | undefined): string | null {
  const match = next ? /[?&]cursor=([^&#]+)/.exec(next) : null;
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

async function readMine(deps: Dependencies): Promise<Schemas["OwnIncident"][]> {
  const rows: Schemas["OwnIncident"][] = [];
  let cursor: string | null = null;
  for (let page = 0; page < MAX_PAGES; page++) {
    const query: { cursor?: string } = cursor === null ? {} : { cursor };
    const answer = unwrap(
      await request(deps, (client, signal) =>
        client.GET("/api/v1/incidents/mine/", { params: { query }, signal }),
      ),
    );
    rows.push(...answer.results);
    cursor = nextCursor(answer.next);
    if (cursor === null) return rows;
  }
  throw new Error("incident_feed_unbounded");
}

async function markRead(deps: Dependencies, incidentId: string, revision: number) {
  const answer = unwrap(
    await request(deps, (client, signal) =>
      client.POST("/api/v1/incidents/{id}/read-cursor/", {
        params: { path: { id: incidentId } },
        body: { last_read_revision: revision },
        signal,
      }),
    ),
  );
  return answer.last_read_revision;
}

/** REST reads complement the existing outbox; they never manufacture sync projections. */
export function createIncidentRemote(deps: Dependencies): IncidentRemote {
  return {
    readTypes: () => readTypes(deps),
    readMine: () => readMine(deps),
    markRead: (incidentId, revision) => markRead(deps, incidentId, revision),
  };
}
