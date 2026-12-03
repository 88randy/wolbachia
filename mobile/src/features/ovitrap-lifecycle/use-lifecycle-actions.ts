import type { LifecycleCompletion } from "./types.ts";
import { useState, useEffect, useRef } from "react";
import type { Dispatch, SetStateAction } from "react";
import type { MessageKey } from "@wolbachia/i18n";
import { actionErrorKey } from "./action-error-key.ts";
import { assertIdentity, StaleCaptureError } from "./capture-identity.ts";
import { runLifecycleAction } from "./run-action.ts";
import type { Snapshot, LifecycleService } from "./service.ts";
import type { DraftPatch } from "./types.ts";
interface Input {
  readonly state: Snapshot | null;
  readonly setState: Dispatch<SetStateAction<Snapshot | null>>;
  readonly refresh: (completion?: LifecycleCompletion) => Promise<void>;
  readonly service: LifecycleService;
  readonly setError: (key: MessageKey | null) => void;
}
function editLifecycle(input: Input, patch: DraftPatch, eventId: string): void {
  const { state, setState, refresh, service, setError } = input;
  try {
    assertIdentity(state ?? { draft: null }, eventId);
    service.draftBuffer.edit(eventId, patch);
    setState((current) => (current ? service.draftBuffer.merge(current) : current));
  } catch (error) {
    setError(actionErrorKey(error));
    return;
  }
  void service.draftBuffer
    .persist(service, eventId)
    .then(() => refresh())
    .catch((error: unknown) => {
      setError(actionErrorKey(error));
      if (error instanceof StaleCaptureError)
        void refresh().catch(() => {
          setError("mobile.ovitrap.staleView");
        });
    });
}
/** Counts overlapping work (an action and the background download) so one end never clears the other. */
function usePendingWork(alive: { readonly current: boolean }) {
  const [pending, setPending] = useState(0);
  const whileBusy = async <T>(task: () => Promise<T>): Promise<T> => {
    setPending((count) => count + 1);
    try {
      return await task();
    } finally {
      if (alive.current) setPending((count) => count - 1);
    }
  };
  return { isBusy: pending > 0, whileBusy };
}

export function useLifecycleActions(input: Input) {
  const alive = useMounted();
  const { isBusy, whileBusy } = usePendingWork(alive);
  const run = async (
    action: () => Promise<Snapshot>,
    eventId: string | null,
    options: boolean | { readonly startsDraft?: boolean; readonly onSuccess?: () => void } = false,
  ) => {
    const config = typeof options === "boolean" ? { startsDraft: options } : options;
    const result = await whileBusy(() =>
      runLifecycleAction(
        { ...input, ...config, isCurrentView: () => alive.current },
        action,
        eventId,
      ),
    );
    return alive.current && result;
  };
  const edit = (patch: DraftPatch, eventId: string) => {
    editLifecycle(input, patch, eventId);
  };
  return { isBusy, run, edit, whileBusy };
}

function useMounted() {
  const alive = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  return alive;
}
