import { CancelledError } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { useSessionIdentity } from "../session/use-session-identity";
import { useSessionGuard } from "../session/use-session-guard";
import type { SessionGuard } from "../session/use-session-guard";
import { schedulingContext } from "./scheduling-access";

/** Session epoch plus authorization context owns a command; stale responses cannot publish. */
export function useSchedulingGuard(): () => SessionGuard {
  const begin = useSessionGuard();
  const context = schedulingContext(useSessionIdentity());
  const isMounted = useRef(true);
  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);
  const current = useRef({ context, epoch: 0 });
  if (current.current.context !== context)
    current.current = { context, epoch: current.current.epoch + 1 };
  const epoch = current.current.epoch;
  return () => {
    const guard = begin();
    return {
      signal: guard.signal,
      isStale: () => !isMounted.current || guard.isStale() || epoch !== current.current.epoch,
    };
  };
}

/** Never replay a write after reauthentication; its original caller must explicitly retry. */
export async function runSchedulingWrite<T>(
  begin: () => SessionGuard,
  send: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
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
}
