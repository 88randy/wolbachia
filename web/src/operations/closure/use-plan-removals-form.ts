import { CancelledError } from "@tanstack/react-query";
import { ApiError } from "@wolbachia/api-client";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useToast } from "../../ui/toast-context";
import type { Readiness } from "./closure-policy";
import { usePlanRemovals } from "./use-closure-commands";

const CONFLICT = 409;

/** Toasts of the plan write; a 409 also refreshes the readiness it was based on. */
function usePlanFeedback(refresh: () => void) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const done = (count: number) => {
    showToast({ message: t("closure.plan.done", { count }), tone: "success" });
    refresh();
  };
  const fail = (error: unknown) => {
    if (error instanceof CancelledError) return;
    const isConflict = error instanceof ApiError && error.status === CONFLICT;
    showToast({
      message: t(isConflict ? "closure.plan.conflict" : "closure.plan.failure"),
      tone: "critical",
    });
    if (isConflict) refresh();
  };
  return { done, fail };
}

/** Courier and day of the plan, and the one explicit write. */
export function usePlanRemovalsForm(quadrantId: string, readiness: Readiness, refresh: () => void) {
  const plan = usePlanRemovals(quadrantId);
  const feedback = usePlanFeedback(refresh);
  const [courier, setCourier] = useState("");
  const [day, setDay] = useState("");
  const isReady = courier !== "" && day !== "";
  const submit = () => {
    if (!isReady || plan.isPending) return;
    plan.mutate(
      { courier_id: courier, due_date: day, expected_revision: readiness.revision },
      {
        onSuccess: (result) => {
          feedback.done(result.tasks.length);
        },
        onError: feedback.fail,
      },
    );
  };
  return { courier, setCourier, day, setDay, isReady, isPending: plan.isPending, submit };
}
