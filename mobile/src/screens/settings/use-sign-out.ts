import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useServices } from "../../app/services-context.ts";
import type { ShiftOpenService } from "../../features/shift-open/service.ts";
import { hasPendingWork } from "../../features/unfinished-drafts/types.ts";
import type { PendingWork } from "../../features/unfinished-drafts/types.ts";
import type { SignOutResult, SignOutService } from "./sign-out-service.ts";

export type SignOutNotice =
  { readonly kind: "pending"; readonly pending: PendingWork } | { readonly kind: "failed" } | null;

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
  return result.status === "pending" ? { kind: "pending", pending: result.pending } : null;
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

/**
 * After drafts were discarded, the block is counted again: still pending keeps the breakdown, and
 * when nothing is left the normal sign-out confirmation opens again.
 */
function useRecountOnDraftsChange(input: {
  readonly signOut: SignOutService;
  readonly draftsRevision: number;
  readonly isBlocked: boolean;
  readonly onResult: (pending: PendingWork) => void;
}) {
  const { signOut, draftsRevision, isBlocked, onResult } = input;
  useEffect(() => {
    if (draftsRevision === 0 || !isBlocked) return;
    let isCurrent = true;
    void signOut.pendingWork().then(
      (pending) => {
        if (isCurrent) onResult(pending);
      },
      () => undefined,
    );
    return () => {
      isCurrent = false;
    };
  }, [signOut, draftsRevision, isBlocked, onResult]);
}

function useRecount(input: {
  readonly signOut: SignOutService;
  readonly draftsRevision: number;
  readonly notice: SignOutNotice;
  readonly setNotice: (notice: SignOutNotice) => void;
  readonly setIsConfirming: (isConfirming: boolean) => void;
}) {
  const { signOut, draftsRevision, notice, setNotice, setIsConfirming } = input;
  const onResult = useCallback(
    (pending: PendingWork) => {
      if (hasPendingWork(pending)) {
        setNotice({ kind: "pending", pending });
      } else {
        setNotice(null);
        setIsConfirming(true);
      }
    },
    [setNotice, setIsConfirming],
  );
  useRecountOnDraftsChange({
    signOut,
    draftsRevision,
    isBlocked: notice?.kind === "pending",
    onResult,
  });
}

/** Records still to send, read each time the confirmation opens, plus the current signal. */
function useSheetFacts(signOut: SignOutService, isConfirming: boolean) {
  const { auth } = useServices();
  const { isOnline } = useSyncExternalStore(auth.subscribe, auth.getSnapshot);
  const [unsent, setUnsent] = useState(0);
  useEffect(() => {
    if (!isConfirming) return;
    let isCurrent = true;
    void signOut.pendingWork().then(
      (pending) => {
        if (isCurrent) setUnsent(pending.events + pending.files);
      },
      () => undefined,
    );
    return () => {
      isCurrent = false;
    };
  }, [signOut, isConfirming]);
  return { unsent, isOnline };
}

/** Sign-out screen state; the rules (shift, pending work, end) live in `SignOutService`. */
export function useSignOut(draftsRevision: number) {
  const { signOut, shiftOpen } = useServices();
  const [isShiftOpen, setIsShiftOpen] = useShiftOpen(signOut, shiftOpen);
  const [isConfirming, setIsConfirming] = useState(false);
  const markShiftOpen = useCallback(() => {
    setIsShiftOpen(true);
  }, [setIsShiftOpen]);
  const action = useSignOutRun(signOut, markShiftOpen);
  const { notice, setNotice } = action;
  useRecount({ signOut, draftsRevision, notice, setNotice, setIsConfirming });
  return {
    ...useSheetFacts(signOut, isConfirming),
    isShiftOpen,
    isConfirming,
    isBusy: action.isBusy,
    notice,
    request: () => {
      setNotice(null);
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
