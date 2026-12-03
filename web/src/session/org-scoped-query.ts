import { CancelledError, infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import type { QueryClient, QueryFunction, QueryKey } from "@tanstack/react-query";
import type { Me } from "./me";
import { isRecordedIdentity } from "./identity";
import { currentRevision, isSessionKnown } from "./session-revision";

/** Elements of the scope prefix: `["org", userId, organizationSlug]`. */
const SCOPE_LENGTH = 3;

/** First element of every org-scoped key; `organization-cache` drops everything but `["me"]`. */
export const ORG_SCOPE = "org";

/**
 * Who the data belongs to: the user and the organization of the session that asked for it, the
 * session revision it was asked under, and whether the tab is sure about it (`isSettled` is false
 * while it waits for `/me/` after another tab changed the shared session).
 */
export interface SessionIdentity {
  userId: string;
  organizationSlug: string;
  revision: number;
  isSettled: boolean;
  activeCenter?: string;
  authorization?: string;
  hasScope?: boolean;
  permissions?: readonly string[];
}

export function sessionIdentityOf(
  me: Pick<Me, "user" | "organization">,
  revision: number,
  isSettled: boolean,
): SessionIdentity {
  return { userId: me.user.id, organizationSlug: me.organization?.slug ?? "", revision, isSettled };
}

/** `["org", userId, organizationSlug]`: the prefix of every org-scoped key. */
function scopeOf(identity: SessionIdentity): readonly [string, string, string] {
  return [ORG_SCOPE, identity.userId, identity.organizationSlug];
}

/** The previous query was loaded under this very identity AND session revision. */
interface PreviousQuery {
  queryKey: QueryKey;
  meta?: Readonly<Record<string, unknown>> | undefined;
}

function isSameScope(
  identity: SessionIdentity,
  previous: PreviousQuery | undefined,
  acrossCenters: boolean,
): boolean {
  const key: QueryKey = previous?.queryKey ?? [];
  const isSameKey = scopeOf(identity).every((part, index) => key[index] === part);
  return (
    isSameKey &&
    previous?.meta?.["revision"] === identity.revision &&
    (acrossCenters || previous.meta["center"] === identity.activeCenter) &&
    previous.meta["authorization"] === identity.authorization
  );
}

interface OrgScopedOptions<TData> {
  /** The rest of the key: resource and parameters (`["devices", "list", page]`). */
  key: readonly unknown[];
  queryFn: QueryFunction<TData>;
  /**
   * The answer does not depend on the active center (the list of centers itself): keep the
   * previous answer as placeholder when only the center changed, so a picker does not unmount
   * and drop focus. Identity, revision and authorization still have to match.
   */
  placeholderAcrossCenters?: boolean;
  /**
   * `false` when a stale answer must never stay on screen while the next one loads (choices of
   * another route that an operator could pick by mistake). Defaults to keeping it.
   */
  keepPlaceholder?: boolean;
}

/**
 * The only way to define a query whose answer depends on the user or the organization (every
 * list of the back-office). It does three things that must never be forgotten:
 *
 * - the key starts with the user and the organization, so an answer asked for under another
 *   identity can never be read for this one. The revision is NOT in the key: a re-authentication
 *   of the same user must not unmount the screens (drafts survive, #28);
 * - an answer that arrives after the session revision changed (a login, a sign-out, another
 *   identity in `/me/`, or another tab doing any of it) is dropped, and the query waits while the
 *   tab reconciles with `/me/`;
 * - the previous page is kept as placeholder (no flicker while paging) only when it was loaded
 *   under the SAME identity and session revision. `keepPreviousData` alone would keep the old organization's rows on
 *   screen while the new request is pending (#82).
 *
 * `org-scoped-query.test.ts` fails when a query is defined without it.
 */
/** Session epoch and recorded identity protect the full asynchronous request. */
function guardedQuery<T, TPageParam = never>(
  identity: SessionIdentity,
  request: QueryFunction<T, QueryKey, TPageParam>,
): QueryFunction<T, QueryKey, TPageParam> {
  return async (context) => {
    const isTrusted = isRecordedIdentity(
      context.client,
      identity.userId,
      identity.organizationSlug,
    );
    if (!isSessionKnown() || !isTrusted || identity.revision !== currentRevision())
      throw new CancelledError({ revert: true });
    const started = currentRevision();
    const result = await request(context);
    if (currentRevision() !== started) throw new CancelledError({ revert: true });
    return result;
  };
}
export function orgScopedQueryOptions<TData>(
  identity: SessionIdentity,
  {
    key,
    queryFn,
    placeholderAcrossCenters = false,
    keepPlaceholder = true,
  }: OrgScopedOptions<TData>,
) {
  return queryOptions<TData>({
    queryKey: [
      ...scopeOf(identity),
      ...key,
      ...(identity.authorization === undefined
        ? []
        : [identity.authorization, identity.activeCenter ?? ""]),
    ],
    // Read back by the placeholder rule: data of an earlier revision is never a placeholder.
    meta: {
      revision: identity.revision,
      center: identity.activeCenter,
      authorization: identity.authorization,
    },
    // Waits for `/me/` after another tab changed the session: the cached identity may be stale.
    enabled: identity.isSettled,
    queryFn: guardedQuery(identity, queryFn),
    placeholderData: (previous, previousQuery) =>
      keepPlaceholder && isSameScope(identity, previousQuery, placeholderAcrossCenters)
        ? previous
        : undefined,
  });
}

/**
 * Paged (infinite) read under the same rules as `orgScopedQueryOptions`: the scope prefix, the
 * settled identity and the session-revision guard. Feature code never builds these keys by hand.
 */
export function orgScopedInfiniteQueryOptions<TPage, TPageParam>(
  identity: SessionIdentity,
  options: {
    key: readonly unknown[];
    initialPageParam: TPageParam;
    queryFn: QueryFunction<TPage, QueryKey, TPageParam>;
    getNextPageParam: (last: TPage, pages: TPage[], param: TPageParam) => TPageParam | undefined;
  },
) {
  return infiniteQueryOptions({
    queryKey: [...scopeOf(identity), ...options.key],
    meta: { revision: identity.revision },
    enabled: identity.isSettled,
    initialPageParam: options.initialPageParam,
    queryFn: guardedQuery(identity, options.queryFn),
    getNextPageParam: options.getNextPageParam,
  });
}

/** Marks stale every org-scoped query of one resource (the first element after the scope). */
export function invalidateOrgScoped(queryClient: QueryClient, resource: string): Promise<void> {
  return queryClient.invalidateQueries({
    predicate: (query) =>
      query.queryKey[0] === ORG_SCOPE && query.queryKey[SCOPE_LENGTH] === resource,
  });
}

/**
 * The session revision changed (a login of the same user, a sign-out, another tab). Queries
 * pending from the old revision would be dropped as stale on arrival and, being initial fetches,
 * would stay pending forever (invalidating dedupes with them). So they are CANCELLED first and
 * the active ones asked again; data and drafts of the same identity stay on screen meanwhile.
 */
export async function restartOrgScoped(queryClient: QueryClient): Promise<void> {
  const orgScoped = {
    predicate: (query: { queryKey: QueryKey }) => query.queryKey[0] === ORG_SCOPE,
  };
  await queryClient.cancelQueries(orgScoped);
  await queryClient.refetchQueries({ ...orgScoped, type: "active" });
}
