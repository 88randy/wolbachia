import { useState } from "react";
import type { SubmitEvent } from "react";
import type { CloseFlow } from "./use-close-flow";
import { useDeactivateCenter } from "./use-deactivate-center";

const REASON_MIN_LENGTH = 5;

/** The last step of the close flow: the reason, and the deactivation once every row is ready. */
export function useCloseReason(flow: CloseFlow) {
  const [reason, setReason] = useState("");
  const deactivate = useDeactivateCenter(flow.center);
  const isReady = flow.blockingTotal > 0 && flow.readyCount === flow.blockingTotal;
  const isValid = reason.trim().length >= REASON_MIN_LENGTH;
  return {
    reason,
    setReason,
    deactivate,
    isReady,
    isValid,
    onSubmit: (event: SubmitEvent<HTMLFormElement>) => {
      event.preventDefault();
      // Row actions open portalled dialogs whose submit bubbles here: only this form deactivates.
      if (event.target !== event.currentTarget) return;
      if (isReady && isValid) deactivate.mutate(reason.trim());
    },
  };
}

export type CloseReason = ReturnType<typeof useCloseReason>;
