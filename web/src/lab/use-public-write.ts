import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@wolbachia/api-client";
import { invalidateOrgScoped } from "../session/org-scoped-query";
import { reportSessionError } from "../session/session-events";

/** One W75 admin write: refresh the lab caches; the form shows the failure under itself. */
export function usePublicWrite<Input, Output>(run: (input: Input) => Promise<Output>) {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: () => invalidateOrgScoped(cache, "lab"),
    onError: (error) => {
      reportSessionError(error, cache);
    },
  });
}

export function writeFailure(error: unknown) {
  if (error instanceof ApiError && error.code === "contribution_licence_required")
    return "publicCounting.admin.licenceRequired" as const;
  return "publicCounting.admin.failed" as const;
}
