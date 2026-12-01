import { CancelledError, useMutation, useQueryClient } from "@tanstack/react-query";
import { ApiError, unwrap } from "@wolbachia/api-client";
import type { Schemas } from "@wolbachia/api-client";
import type { MessageKey } from "@wolbachia/i18n";
import { useApiClient } from "../api/ApiClientProvider";
import { invalidateOrgScoped } from "../session/org-scoped-query";
import { useToast } from "../ui/toast-context";
import { useTranslation } from "react-i18next";
import { runSchedulingWrite, useSchedulingGuard } from "./use-scheduling-guard";

const CONFLICT = 409;
const FAILURE_KEYS: Readonly<Record<string, MessageKey>> = {
  task_completed: "scheduling.error.completed",
  revisit_rule_not_configured: "scheduling.error.noRule",
  import_has_errors: "scheduling.error.importErrors",
  import_scope_mismatch: "scheduling.error.importScope",
};

/** Plain-language reason of a failed write: somebody else changed it first, or a generic one. */
export function failureKey(error: unknown): MessageKey {
  if (!(error instanceof ApiError)) return "errors.api.generic";
  const coded = FAILURE_KEYS[error.code];
  if (coded) return coded;
  if (error.status === CONFLICT) return "scheduling.error.changed";
  if (error.status === 403) return "scheduling.error.forbidden";
  return "errors.api.generic";
}

function useRefresh() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      ["schedule", "assignments", "risk", "interventions"].map((resource) =>
        invalidateOrgScoped(queryClient, resource),
      ),
    );
}

export function useReassignPending(onDone: () => void) {
  const client = useApiClient();
  const refresh = useRefresh();
  const { showToast } = useToast();
  const { t } = useTranslation();
  const begin = useSchedulingGuard();
  return useMutation({
    mutationFn: (body: Schemas["ReassignRequestRequest"]) =>
      runSchedulingWrite(begin, async (signal) =>
        unwrap(await client.POST("/api/v1/schedule/reassign-pending/", { body, signal })),
      ),
    onSuccess: async () => {
      const guard = begin();
      await refresh();
      if (guard.isStale()) throw new CancelledError({ silent: true });
      showToast({ message: t("scheduling.reassign.done"), tone: "success" });
      onDone();
    },
    onError: async (error) => {
      if (error instanceof CancelledError) return;
      if (!(error instanceof ApiError && error.status === CONFLICT)) {
        showToast({ message: t(failureKey(error)), tone: "critical" });
      }
      await refresh();
    },
  });
}

export function useGenerateWeek() {
  const client = useApiClient();
  const refresh = useRefresh();
  const { showToast } = useToast();
  const { t } = useTranslation();
  const begin = useSchedulingGuard();
  return useMutation({
    mutationFn: (week: string) =>
      runSchedulingWrite(begin, async (signal) =>
        unwrap(await client.POST("/api/v1/schedule/generate/", { body: { week }, signal })),
      ),
    onSuccess: async (result) => {
      const guard = begin();
      await refresh();
      if (guard.isStale()) throw new CancelledError({ silent: true });
      showToast({
        message: t(
          result.created > 0 ? "scheduling.generate.done" : "scheduling.generate.nothing",
          { count: result.created },
        ),
        tone: "success",
      });
    },
    onError: (error) => {
      if (error instanceof CancelledError) return;
      showToast({ message: t(failureKey(error)), tone: "critical" });
    },
  });
}

/** Saves one quadrant move. The caller shows the feedback (it knows the names and the undo). */
export function useMoveQuadrant() {
  const client = useApiClient();
  const refresh = useRefresh();
  const { showToast } = useToast();
  const { t } = useTranslation();
  const begin = useSchedulingGuard();
  return useMutation({
    mutationFn: (body: Schemas["AssignmentRequestRequest"]) =>
      runSchedulingWrite(begin, async (signal) =>
        unwrap(await client.PUT("/api/v1/quadrant-assignments/", { body, signal })),
      ),
    onSuccess: async () => {
      const guard = begin();
      await refresh();
      if (guard.isStale()) throw new CancelledError({ silent: true });
    },
    onError: async (error) => {
      if (error instanceof CancelledError) return;
      showToast({ message: t(failureKey(error)), tone: "critical" });
      await refresh();
    },
  });
}
