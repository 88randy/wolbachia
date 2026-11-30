import { useEffect, useRef } from "react";
import { hasCaptureConfig } from "./capture-config.ts";
import type { CaptureProps } from "./model.ts";

/** A stuck draft without its lists downloads them once by itself (online), keeping its answers. */
export function useCatalogRecovery({ model, draft }: CaptureProps): boolean {
  const isMissing = !hasCaptureConfig(draft);
  const tried = useRef<string | null>(null);
  useEffect(() => {
    if (!isMissing || tried.current === draft.eventId) return;
    tried.current = draft.eventId;
    void model.run(() => model.service.rehydrateSnapshots(draft.eventId), {
      eventId: draft.eventId,
    });
    // One automatic attempt per draft; the retry button is the courier's.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMissing, draft.eventId]);
  return isMissing;
}
