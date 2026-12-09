import { CancelledError, useMutation } from "@tanstack/react-query";
import { unwrap } from "@wolbachia/api-client";
import type { Schemas } from "@wolbachia/api-client";
import { useApiClient } from "../../api/ApiClientProvider";
import { useSessionGuard } from "../../session/use-session-guard";

/** A late answer from a retired session never publishes; the caller retries on purpose. */
export function useGuardedWrite() {
  const begin = useSessionGuard();
  return async <T>(send: (signal: AbortSignal) => Promise<T>): Promise<T> => {
    const guard = begin();
    if (guard.isStale()) throw new CancelledError({ silent: true });
    try {
      const result = await send(guard.signal);
      if (guard.isStale()) throw new CancelledError({ silent: true });
      return result;
    } catch (error) {
      if (guard.isStale()) throw new CancelledError({ silent: true });
      throw error;
    }
  };
}

/** Schedules one removal task per active ovitrap of the quadrant (idempotent on the server). */
export function usePlanRemovals(quadrantId: string) {
  const client = useApiClient();
  const write = useGuardedWrite();
  return useMutation({
    mutationFn: (body: Schemas["ClosureRemovalPlanRequestRequest"]) =>
      write(async (signal) =>
        unwrap(
          await client.POST("/api/v1/quadrants/{id}/closure/plan-removals/", {
            params: { path: { id: quadrantId } },
            body,
            signal,
          }),
        ),
      ),
  });
}

/** Appends the supervisor's decision on one unrecovered removal; the removal itself is immutable. */
export function useResolveRemoval(removalId: string) {
  const client = useApiClient();
  const write = useGuardedWrite();
  return useMutation({
    mutationFn: (body: Schemas["RemovalResolutionRequestRequest"]) =>
      write(async (signal) =>
        unwrap(
          await client.POST("/api/v1/ovitrap-removals/{id}/resolve/", {
            params: { path: { id: removalId } },
            body,
            signal,
          }),
        ),
      ),
  });
}
