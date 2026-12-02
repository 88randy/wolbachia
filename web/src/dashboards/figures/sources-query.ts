import { unwrap } from "@wolbachia/api-client";
import type { ApiClient, operations } from "@wolbachia/api-client";
import { orgScopedQueryOptions } from "../../session/org-scoped-query";
import type { SessionIdentity } from "../../session/org-scoped-query";
import { isSourceEndpoint } from "./figure-link";
import type { SourceEndpoint } from "./figure-link";

/** The only keys of a figure's `link_filters` the source lists understand. */
const FILTER_KEYS = ["date_from", "date_to", "cohort", "kind", "center", "quadrant"] as const;

export interface SourceRequest {
  endpoint: SourceEndpoint;
  filters: Record<string, string>;
  page: number;
}

/** `null` for an unknown source: the address is not a figure link, so nothing is requested. */
export function readSourceRequest(
  search: Readonly<Record<string, string | undefined>>,
): SourceRequest | null {
  const endpoint = search["endpoint"];
  if (!isSourceEndpoint(endpoint)) return null;
  const filters: Record<string, string> = {};
  for (const key of FILTER_KEYS) {
    const value = search[key];
    if (value) filters[key] = value;
  }
  return { endpoint, filters, page: Math.max(1, Number.parseInt(search["page"] ?? "1", 10) || 1) };
}

export interface SourceRow {
  id: string;
  /** Incidents only: the code opens the record. */
  code: string | null;
  cells: readonly string[];
}

export interface SourcePage {
  count: number;
  next: string | null;
  previous: string | null;
  rows: SourceRow[];
}

/** The incidents query is a superset of the other three source lists' dashboard parameters. */
type SourceQuery = NonNullable<operations["incidents_list"]["parameters"]["query"]>;

interface Call {
  client: ApiClient;
  options: { params: { query: SourceQuery }; signal: AbortSignal };
}

const paging = (body: { count: number; next?: string | null; previous?: string | null }) => ({
  count: body.count,
  next: body.next ?? null,
  previous: body.previous ?? null,
});

/** Each source list is read in its dashboard mode; its own permissions are rechecked server side. */
const FETCHERS: Record<SourceEndpoint, (call: Call) => Promise<SourcePage>> = {
  "/api/v1/schedule/": async ({ client, options }) => {
    const body = unwrap(await client.GET("/api/v1/schedule/", options));
    return {
      ...paging(body),
      rows: (body.dashboard_sources ?? []).map((task) => ({
        id: task.id,
        code: null,
        cells: [task.code, task.date, task.is_completed ? "done" : "pending"],
      })),
    };
  },
  "/api/v1/shifts/": async ({ client, options }) => {
    const body = unwrap(await client.GET("/api/v1/shifts/", options));
    return {
      ...paging(body),
      rows: (body.dashboard_sources ?? []).map((shift) => ({
        id: shift.id,
        code: null,
        cells: [shift.code, String(shift.dashboard_km)],
      })),
    };
  },
  "/api/v1/incidents/": async ({ client, options }) => {
    const body = unwrap(await client.GET("/api/v1/incidents/", options));
    return {
      ...paging(body),
      rows: (body.dashboard_sources ?? []).map((incident) => ({
        id: incident.id,
        code: incident.code,
        cells: [incident.code, incident.state],
      })),
    };
  },
  "/api/v1/fuel-loads/": async ({ client, options }) => {
    const body = unwrap(await client.GET("/api/v1/fuel-loads/", options));
    return {
      ...paging(body),
      rows: body.results.map((load) => ({
        id: load.id,
        code: null,
        cells: [load.created_at, load.litres, String(load.odometer_km)],
      })),
    };
  },
};

function fetchPage(client: ApiClient, request: SourceRequest, signal: AbortSignal) {
  // Keys are whitelisted in `readSourceRequest`; the server validates their values.
  const query = { ...request.filters, dashboard: "operations", page: request.page } as SourceQuery;
  return FETCHERS[request.endpoint]({ client, options: { params: { query }, signal } });
}

export function sourcesOptions(
  client: ApiClient,
  identity: SessionIdentity,
  request: SourceRequest | null,
) {
  return {
    ...orgScopedQueryOptions(identity, {
      key: ["figures", "sources", request],
      keepPlaceholder: false,
      queryFn: ({ signal }) =>
        request ? fetchPage(client, request, signal) : Promise.reject(new Error("no source")),
    }),
    enabled: identity.isSettled && request !== null,
  };
}
