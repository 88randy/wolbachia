import { useQueryClient } from "@tanstack/react-query";
import { unwrap } from "@wolbachia/api-client";
import { reportSessionError } from "../../session/session-events";
import { useSessionGuard } from "../../session/use-session-guard";
import { InventoryRateLimit } from "../inventory-failure";

export type CallOutcome<T> = { ok: true; value: T } | { ok: false; error: unknown };

/** What `unwrap` does, plus the 429 of a busy inventory (it carries the retry time). */
export function unwrapScan<T>(reply: { response: Response; data?: T; error?: unknown }): {
  data: T;
  status: number;
} {
  if (reply.response.status === 429) throw new InventoryRateLimit(reply.response, reply.error);
  return { data: unwrap(reply), status: reply.response.status };
}

/**
 * One POST that must not outlive the session that sent it: a stale answer (another login, a
 * screen that is gone) resolves to `undefined` and never reaches the screen. A failed call
 * is reported to the session (a 401 renews it) and handed back for the screen to explain.
 */
export function useGuardedCall() {
  const begin = useSessionGuard();
  const cache = useQueryClient();
  return async <T>(
    call: (signal: AbortSignal) => Promise<T>,
  ): Promise<CallOutcome<T> | undefined> => {
    const guard = begin();
    if (guard.isStale()) return undefined;
    try {
      const value = await call(guard.signal);
      return guard.isStale() ? undefined : { ok: true, value };
    } catch (error) {
      if (guard.isStale()) return undefined;
      reportSessionError(error, cache);
      return { ok: false, error };
    }
  };
}
