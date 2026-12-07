import { useCallback, useEffect, useState } from "react";
import { useServices } from "../../app/services-context.ts";
import type { ShiftOpenService } from "../../features/shift-open/service.ts";
import type { SignOutResult, SignOutService } from "./sign-out-service.ts";

export type SignOutNotice =
  { readonly kind: "pending"; readonly count: number } | { readonly kind: "failed" } | null;

function useShiftOpen(signOut: SignOutService, shiftOpen: ShiftOpenService) {
  const [isShiftOpen, setIsShiftOpen] = useState<boolean | null>(null);
  useEffect(() => {
    let isCurrent = true;
    const read = () => {
      void signOut.isShiftOpen().then(
        (value) => {
          if (isCurrent) setIsShiftOpen(value);
        },
        () => undefined,
      );
    };
    read();
    const stop = shiftOpen.subscribe(read);
    return () => {
      isCurrent = false;
      stop();
    };
  }, [signOut, shiftOpen]);
  return [isShiftOpen, setIsShiftOpen] as const;
}

function noticeOf(result: SignOutResult): SignOutNotice {
  return result.status === "pending" ? { kind: "pending", count: result.remaining } : null;
}

/** Runs the sign-out and turns its refusal into a notice; the service owns every rule. */
function useSignOutRun(signOut: SignOutService, onShiftOpen: () => void) {
  const [isBusy, setIsBusy] = useState(false);
  const [notice, setNotice] = useState<SignOutNotice>(null);
  const run = useCallback(
    (onSettled: () => void) => {
      setIsBusy(true);
      void signOut
        .signOut()
        .then(
          (result) => {
            if (result.status === "shiftOpen") onShiftOpen();
            setNotice(noticeOf(result));
          },
          () => {
            setNotice({ kind: "failed" });
          },
        )
        .finally(() => {
          setIsBusy(false);
          onSettled();
        });
    },
    [signOut, onShiftOpen],
  );
  return { isBusy, notice, run, setNotice };
}

/** Sign-out screen state; the rules (shift, pending work, end) live in `SignOutService`. */
export function useSignOut() {
  const { signOut, shiftOpen } = useServices();
  const [isShiftOpen, setIsShiftOpen] = useShiftOpen(signOut, shiftOpen);
  const [isConfirming, setIsConfirming] = useState(false);
  const markShiftOpen = useCallback(() => {
    setIsShiftOpen(true);
  }, [setIsShiftOpen]);
  const action = useSignOutRun(signOut, markShiftOpen);
  return {
    isShiftOpen,
    isConfirming,
    isBusy: action.isBusy,
    notice: action.notice,
    request: () => {
      action.setNotice(null);
      setIsConfirming(true);
    },
    cancel: () => {
      setIsConfirming(false);
    },
    confirm: () => {
      action.run(() => {
        setIsConfirming(false);
      });
    },
  };
}
