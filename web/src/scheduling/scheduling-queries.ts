import { ApiError, unwrap } from "@wolbachia/api-client";
import type { ApiClient } from "@wolbachia/api-client";
import {
  PERSON_NAME_PERMISSIONS,
  QUADRANT_NAME_PERMISSIONS,
  holdsAny,
} from "../lookups/lookup-permissions";
import { orgScopedQueryOptions } from "../session/org-scoped-query";
import type { SessionIdentity } from "../session/org-scoped-query";
import type { TableState } from "../data-table/table-types";

export const MAX_PAGE = 200;

const BUSY = 429;
const MAX_BUSY_RETRIES = 5;
const BASE_DELAY_MS = 400;
const MAX_DELAY_MS = 4000;

/**
 * The server answers 429 while another reader or writer holds the planning lock (for example
 * right after "Armar la semana", when two screens refetch at once). That is "try again in a
 * moment", never an error screen, so those reads wait and retry with a growing pause.
 */
const WHEN_BUSY = {
  retry: (failures: number, error: unknown) =>
    error instanceof ApiError && error.status === BUSY && failures < MAX_BUSY_RETRIES,
  retryDelay: (failures: number) => Math.min(MAX_DELAY_MS, BASE_DELAY_MS * 2 ** failures),
};

export interface ScheduleFilter {
  week: string;
  day?: string;
  courier?: string;
  quadrant?: string;
  code?: string;
  center?: string;
  page?: number;
  pageSize: number;
}

/** Tasks of a week (or a day) with the load per courier. Server-side filters only. */
export function scheduleOptions(client: ApiClient, identity: SessionIdentity, f: ScheduleFilter) {
  const options = orgScopedQueryOptions(identity, {
    key: ["schedule", "list", f],
    keepPlaceholder: false,
    queryFn: async ({ signal }) =>
      unwrap(
        await client.GET("/api/v1/schedule/", {
          params: {
            query: {
              week: f.week,
              page_size: f.pageSize,
              ...(f.page ? { page: f.page } : {}),
              ...(f.day ? { day: f.day } : {}),
              ...(f.courier ? { courier: f.courier } : {}),
              ...(f.quadrant ? { quadrant: f.quadrant } : {}),
              ...(f.code ? { code: f.code } : {}),
              ...(f.center ? { center: f.center } : {}),
            },
          },
          signal,
        }),
      ),
  });
  return { ...options, ...WHEN_BUSY };
}

export function assignmentsOptions(client: ApiClient, identity: SessionIdentity) {
  return orgScopedQueryOptions(identity, {
    key: ["assignments", "list"],
    queryFn: async ({ signal }) =>
      unwrap(
        await client.GET("/api/v1/quadrant-assignments/", {
          params: { query: { page_size: MAX_PAGE, ordering: "code" } },
          signal,
        }),
      ),
  });
}

/** Display names of staff (names only). A missing or forbidden directory never blocks the screen. */
export function couriersOptions(client: ApiClient, identity: SessionIdentity) {
  const options = orgScopedQueryOptions(identity, {
    key: ["people", "names"],
    queryFn: async ({ signal }) =>
      unwrap(
        await client.GET("/api/v1/lookups/users/", {
          params: { query: { page_size: MAX_PAGE } },
          signal,
        }),
      ).results,
  });
  return {
    ...options,
    enabled: options.enabled && holdsAny(identity.permissions, PERSON_NAME_PERMISSIONS),
  };
}

/** Quadrant codes and outlines (no blocks, points or history), for names and pickers. */
export function quadrantNamesOptions(client: ApiClient, identity: SessionIdentity) {
  const options = orgScopedQueryOptions(identity, {
    key: ["quadrants", "names"],
    queryFn: async ({ signal }) =>
      unwrap(
        await client.GET("/api/v1/lookups/quadrants/", {
          params: { query: { page_size: MAX_PAGE } },
          signal,
        }),
      ).results,
  });
  return {
    ...options,
    enabled: options.enabled && holdsAny(identity.permissions, QUADRANT_NAME_PERMISSIONS),
  };
}

export function quadrantsOptions(client: ApiClient, identity: SessionIdentity) {
  return orgScopedQueryOptions(identity, {
    key: ["quadrants", "directory"],
    queryFn: async ({ signal }) =>
      unwrap(
        await client.GET("/api/v1/quadrants/", {
          params: { query: { page_size: MAX_PAGE } },
          signal,
        }),
      ).results,
  });
}

/** The part of a table state the scheduling reads depend on. */
export type ListState = Pick<TableState, "page" | "filters"> &
  Partial<Pick<TableState, "sort" | "isSortExplicit">>;

/** The explicit sort of a table as the API `ordering` value. */
function orderingOf(state: ListState): string | undefined {
  const sort = state.sort;
  if (!state.isSortExplicit || !sort) return undefined;
  return `${sort.direction === "desc" ? "-" : ""}${sort.id}`;
}

/** The API client and the session a query runs for. */
export interface QueryScope {
  client: ApiClient;
  identity: SessionIdentity;
}

/** The list state of a table and how many rows each page holds. */
export interface ListPage {
  state: ListState;
  pageSize: number;
}

export function risksOptions(
  { client, identity }: QueryScope,
  week: string,
  { state, pageSize }: ListPage,
) {
  const query = {
    week,
    page: state.page,
    page_size: pageSize,
    code: state.filters["code"],
    block: state.filters["block"],
    quadrant: state.filters["quadrant"],
    ordering: orderingOf(state),
  };
  return orgScopedQueryOptions(identity, {
    key: ["risk", "list", query],
    queryFn: async ({ signal }) =>
      unwrap(await client.GET("/api/v1/risk-categories/", { params: { query }, signal })),
  });
}

export function interventionsOptions(
  { client, identity }: QueryScope,
  { state, pageSize }: ListPage,
) {
  const query = {
    page: state.page,
    page_size: pageSize,
    date_from: state.filters["date_from"],
    date_to: state.filters["date_to"],
    ordering: orderingOf(state),
  };
  return orgScopedQueryOptions(identity, {
    key: ["interventions", "list", query],
    queryFn: async ({ signal }) =>
      unwrap(await client.GET("/api/v1/third-party-interventions/", { params: { query }, signal })),
  });
}

export function interventionTypesOptions(client: ApiClient, identity: SessionIdentity) {
  return orgScopedQueryOptions(identity, {
    key: ["catalogs", "intervention-type"],
    queryFn: async ({ signal }) =>
      unwrap(
        await client.GET("/api/v1/catalogs/{catalog_slug}/items/", {
          params: {
            path: { catalog_slug: "intervention-type" },
            query: { is_active: "true", page_size: MAX_PAGE },
          },
          signal,
        }),
      ).results,
  });
}

/** Block codes from the codes-only lookup; with no lookup permission the request is not sent. */
export function blocksDirectoryOptions(client: ApiClient, identity: SessionIdentity) {
  const options = orgScopedQueryOptions(identity, {
    key: ["blocks", "directory"],
    queryFn: async ({ signal }) =>
      unwrap(
        await client.GET("/api/v1/lookups/blocks/", {
          params: { query: { page_size: MAX_PAGE } },
          signal,
        }),
      ).results,
  });
  return {
    ...options,
    enabled: options.enabled && holdsAny(identity.permissions, QUADRANT_NAME_PERMISSIONS),
  };
}

export interface DayLoad {
  loads: { courier: string | null; load: number }[];
  /** Every point of the day, visited or not. */
  count: number;
  target: number;
  revision: number;
}

async function readDayLoad(
  client: ApiClient,
  query: { week: string; day: string; page_size: number },
  signal: AbortSignal,
): Promise<DayLoad> {
  const page = unwrap(await client.GET("/api/v1/schedule/", { params: { query }, signal }));
  return { loads: page.load, count: page.count, target: page.target, revision: page.revision };
}

/**
 * The load of each courier on each day of a week. The server plans under a lock that answers 429
 * to concurrent readers, so the seven days are asked one after the other, never in parallel.
 */
export function weekLoadsOptions(
  { client, identity }: QueryScope,
  week: string,
  {
    days,
    filters = {},
  }: { days: readonly string[]; filters?: { quadrant?: string; code?: string; center?: string } },
) {
  const options = orgScopedQueryOptions(identity, {
    key: ["schedule", "week-loads", week, filters],
    queryFn: async ({ signal }) => {
      const result: DayLoad[] = [];
      for (const day of days) {
        const query = { week, day, page_size: 1, ...filters };
        result.push(await readDayLoad(client, query, signal));
      }
      return result;
    },
  });
  // Three screens read this at once; seven requests under a lock are worth reusing for a moment.
  return { ...options, ...WHEN_BUSY, staleTime: 20_000 };
}
