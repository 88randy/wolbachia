import { useCallback, useEffect, useRef, useState } from "react";
import type { FutureTaskWarning } from "./future-task.ts";

/** One scanner attempt owns the choice; retirement settles it before another attempt can start. */
export function useFutureTaskWarning() {
  const [warning, setWarning] = useState<FutureTaskWarning | null>(null);
  const pending = useRef<((canContinue: boolean) => void) | null>(null);
  const answer = useCallback((canContinue: boolean) => {
    const resolve = pending.current;
    pending.current = null;
    setWarning(null);
    resolve?.(canContinue);
  }, []);
  const confirm = useCallback((next: FutureTaskWarning) => {
    pending.current?.(false);
    setWarning(next);
    return new Promise<boolean>((resolve) => {
      pending.current = resolve;
    });
  }, []);
  const cancel = useCallback(() => {
    answer(false);
  }, [answer]);
  useEffect(() => cancel, [cancel]);
  return {
    warning,
    confirm,
    cancel,
    continue: () => {
      answer(true);
    },
  };
}
