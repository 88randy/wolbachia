import { useEffect, useRef } from "react";
import type { StartInput } from "./new-draft.ts";
import { isSessionError } from "./service.ts";
import type { M09Model } from "./use-m-09.ts";

/**
 * Starts the action (replace, move, retire) by itself the first time the screen has its data, so
 * the courier lands on the first question. A saved action is never replaced by a new one here.
 */
export function useAutoBegin(model: M09Model, input: StartInput): void {
  const hasBegun = useRef(false);
  const { state, run, whileBusy, service, refresh } = model;
  useEffect(() => {
    if (state === null || hasBegun.current) return;
    hasBegun.current = true;
    const isOpenDraft = state.draft !== null && state.event === null && !state.isShiftBlocked;
    const eventId = state.draft?.eventId ?? null;
    void (async () => {
      if (!isOpenDraft) await run(() => service.start(input, eventId), eventId, true);
      // Busy while downloading, so the reason page does not flash "no reasons" before the list arrives.
      await whileBusy(() => updateConfiguration(service, refresh));
    })();
  }, [state, run, whileBusy, service, refresh, input]);
}

/** Background: never blocks the first question; offline keeps the last downloaded lists. */
export async function updateConfiguration(
  service: Pick<M09Model["service"], "read" | "updateConfiguration">,
  refresh: M09Model["refresh"],
): Promise<void> {
  try {
    const current = await service.read();
    if (current.event) return;
    await service.updateConfiguration(current.draft?.eventId ?? null);
    await refresh();
  } catch (error) {
    // A changed session or draft has its own notice; anything else leaves a trace.
    if (!isSessionError(error))
      console.warn(
        "lifecycle.configuration_failed",
        error instanceof Error ? error.name : "unknown",
      );
  }
}
