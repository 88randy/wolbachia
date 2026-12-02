import { CancelledError } from "@tanstack/react-query";
import type { QueryFunction } from "@tanstack/react-query";
import { orgScopedQueryOptions } from "../session/org-scoped-query";
import type { SessionIdentity } from "../session/org-scoped-query";

export type InventoryReadContext =
  { mode: "admission" } | { mode: "custody"; location: string } | { mode: "invalid" };
export interface InventoryReadScope {
  identity: SessionIdentity;
  readContext?: InventoryReadContext;
  context?: string;
  pathname?: string;
  isCurrentRead?: () => boolean;
}
export function inventoryReadContext(search: Record<string, unknown>): InventoryReadContext {
  if (!("custody_location" in search)) return { mode: "admission" };
  const value = search["custody_location"];
  return typeof value === "string" && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value)
    ? { mode: "custody", location: value.toLowerCase() }
    : { mode: "invalid" };
}
export function assertInventoryRead(scope: InventoryReadScope, signal: AbortSignal) {
  if (signal.aborted || scope.readContext?.mode === "invalid" || scope.isCurrentRead?.() === false)
    throw new CancelledError({ revert: true });
}
export function assertInventoryAction(scope: InventoryReadScope, signal: AbortSignal) {
  assertInventoryRead(scope, signal);
  if (scope.readContext?.mode === "custody") throw new CancelledError({ revert: true });
}
function sharedScope(scope: InventoryReadScope): InventoryReadScope {
  return { identity: scope.identity, readContext: scope.readContext, pathname: scope.pathname };
}
/** Private entry keys and remounted consumers retain the central session placeholder policy. */
export function inventoryScopedOptions<T>(
  fullScope: InventoryReadScope,
  request: {
    key: readonly unknown[];
    queryFn: QueryFunction<T>;
    keepPlaceholder?: boolean;
    /**
     * Read-only totals that do not depend on the screen that asked: the key stays the same on every
     * mount (the per-mount fence made each visit, and each StrictMode remount, a new query), and
     * a view that went away must not cancel a read another mount shares.
     */
    isShared?: boolean;
  },
) {
  const scope = request.isShared === true ? sharedScope(fullScope) : fullScope;
  const fence = scope.context ?? JSON.stringify([scope.identity, scope.readContext]);
  const options = orgScopedQueryOptions(scope.identity, {
    key: [...request.key, fence],
    keepPlaceholder: request.keepPlaceholder,
    queryFn: async (context) => {
      assertInventoryRead(scope, context.signal);
      try {
        return await request.queryFn(context);
      } finally {
        assertInventoryRead(scope, context.signal);
      }
    },
  });
  return {
    ...options,
    enabled: scope.identity.isSettled && scope.readContext?.mode !== "invalid",
  };
}
