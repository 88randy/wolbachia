import { CancelledError, useMutation } from "@tanstack/react-query";
import { ApiError, unwrap } from "@wolbachia/api-client";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useApiClient } from "../../api/ApiClientProvider";
import { useGuardedWrite } from "../../operations/closure/use-closure-commands";
import { useToast } from "../../ui/toast-context";
import { useVoidLimits } from "../../void";

const CONFLICT = 409;
const FORBIDDEN = 403;
type Failure =
  "geography.reopen.conflict" | "geography.reopen.failure" | "errors.api.permissionDenied";
interface Target {
  id: string;
  revision: number;
}

function failureOf(error: unknown): Failure {
  if (error instanceof ApiError && error.status === CONFLICT) return "geography.reopen.conflict";
  if (error instanceof ApiError && error.status === FORBIDDEN) return "errors.api.permissionDenied";
  return "geography.reopen.failure";
}

function useReopenRequest(quadrant: Target) {
  const client = useApiClient();
  const write = useGuardedWrite();
  return useMutation({
    mutationFn: (reason: string) =>
      write(async (signal) =>
        unwrap(
          await client.POST("/api/v1/quadrants/{id}/reopen/", {
            params: { path: { id: quadrant.id } },
            body: { expected_revision: quadrant.revision, reason: reason.trim() },
            signal,
          }),
        ),
      ),
  });
}

function useReopenFields() {
  const [isOpen, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [failure, setFailure] = useState<Failure | null>(null);
  return { isOpen, setOpen, reason, setReason, failure, setFailure };
}

/** Explicit reopening of a closed quadrant: a required reason; the closure is voided, not deleted (#431). */
export function useReopenQuadrant(quadrant: Target, refresh: () => void) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const limits = useVoidLimits();
  const request = useReopenRequest(quadrant);
  const fields = useReopenFields();
  const { reason, setOpen, setReason, setFailure } = fields;
  const isValid = reason.trim().length >= limits.minLength && reason.length <= limits.maxLength;
  const done = () => {
    setOpen(false);
    setReason("");
    setFailure(null);
    showToast({ message: t("geography.reopen.done"), tone: "success" });
    refresh();
  };
  const fail = (error: unknown) => {
    if (error instanceof CancelledError) return;
    setFailure(failureOf(error));
    if (error instanceof ApiError && error.status === CONFLICT) refresh();
  };
  const submit = () => {
    if (isValid && !request.isPending) request.mutate(reason, { onSuccess: done, onError: fail });
  };
  return { ...fields, limits, isValid, isPending: request.isPending, submit };
}
