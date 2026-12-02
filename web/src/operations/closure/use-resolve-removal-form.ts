import { CancelledError } from "@tanstack/react-query";
import { ApiError } from "@wolbachia/api-client";
import { useState } from "react";
import { useVoidLimits } from "../../void";
import { useResolveRemoval } from "./use-closure-commands";

const CONFLICT = 409;
export type Outcome = "recovered_later" | "written_off";
type Failure = "closure.resolve.conflict" | "closure.resolve.failure";

function useResolveFields() {
  const [isOpen, setOpen] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | "">("");
  const [reason, setReason] = useState("");
  const [failure, setFailure] = useState<Failure | null>(null);
  const reset = () => {
    setOpen(false);
    setOutcome("");
    setReason("");
    setFailure(null);
  };
  return { isOpen, setOpen, outcome, setOutcome, reason, setReason, failure, setFailure, reset };
}

/** Outcome and reason of one resolution; a 409 keeps the dialog open and refreshes readiness. */
export function useResolveRemovalForm(removalId: string, refresh: () => void) {
  const limits = useVoidLimits();
  const resolve = useResolveRemoval(removalId);
  const fields = useResolveFields();
  const { outcome, reason } = fields;
  const isValid =
    outcome !== "" && reason.trim().length >= limits.minLength && reason.length <= limits.maxLength;
  const fail = (error: unknown) => {
    if (error instanceof CancelledError) return;
    const isConflict = error instanceof ApiError && error.status === CONFLICT;
    fields.setFailure(isConflict ? "closure.resolve.conflict" : "closure.resolve.failure");
    if (isConflict) refresh();
  };
  const submit = () => {
    if (!isValid || resolve.isPending) return;
    const done = () => {
      fields.reset();
      refresh();
    };
    resolve.mutate(
      { expected_state: "unrecovered", outcome, reason },
      { onSuccess: done, onError: fail },
    );
  };
  return { ...fields, limits, isValid, isPending: resolve.isPending, submit };
}
