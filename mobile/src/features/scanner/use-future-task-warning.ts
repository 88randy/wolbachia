import { useCallback, useEffect, useRef, useState } from "react";
import type { EarlyReason } from "../ovitrap-check/types.ts";
import type { FutureTaskWarning } from "./future-task.ts";

export const NO_EARLY_REASON: EarlyReason = { earlyReasonCode: null, earlyReasonNote: "" };

/** One outstanding answer: `wait` opens it, `settle` resolves it once. */
function usePendingChoice() {
  const pending = useRef<((choice: EarlyReason | null) => void) | null>(null);
  const settle = useCallback((choice: EarlyReason | null) => {
    const resolve = pending.current;
    pending.current = null;
    resolve?.(choice);
  }, []);
  const wait = useCallback(
    () =>
      new Promise<EarlyReason | null>((resolve) => {
        pending.current = resolve;
      }),
    [],
  );
  return { settle, wait };
}

/** One scanner attempt owns the choice; retirement settles it before another attempt can start. */
export function useFutureTaskWarning() {
  const [warning, setWarning] = useState<FutureTaskWarning | null>(null);
  const [reason, setReason] = useState<EarlyReason>(NO_EARLY_REASON);
  const { settle, wait } = usePendingChoice();
  const answer = useCallback(
    (choice: EarlyReason | null) => {
      setWarning(null);
      setReason(NO_EARLY_REASON);
      settle(choice);
    },
    [settle],
  );
  const confirm = useCallback(
    (next: FutureTaskWarning) => {
      answer(null);
      setWarning(next);
      return wait();
    },
    [answer, wait],
  );
  const cancel = useCallback(() => {
    answer(null);
  }, [answer]);
  useEffect(() => cancel, [cancel]);
  // Continue answers with the chosen #391 reason (or none, when the catalog offers none).
  const proceed = () => {
    answer(reason);
  };
  return { warning, reason, setReason, confirm, cancel, continue: proceed };
}
