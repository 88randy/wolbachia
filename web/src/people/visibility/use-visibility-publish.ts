import { useRef } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { unwrap } from "@wolbachia/api-client";
import { useTranslation } from "react-i18next";
import { invalidateOrgScoped } from "../../session/org-scoped-query";
import { useToast } from "../../ui/toast-context";
import { VISIBILITY_RESOURCE, publishVisibility, visibilityFailure } from "./visibility-query";
import type { VisibilityDraft, VisibilityScope, VisibilityTarget } from "./visibility-query";

/**
 * Publishes a visibility version. An identical retry reuses its `command_id`, so a lost answer
 * never publishes twice; any change of the draft is a new command.
 */
export function useVisibilityPublish(scope: VisibilityScope, target: VisibilityTarget) {
  const { t } = useTranslation();
  const cache = useQueryClient();
  const { showToast } = useToast();
  const attempt = useRef<{ key: string; id: string } | null>(null);
  const mutation = useMutation({
    mutationFn: async (draft: VisibilityDraft) => {
      const key = [draft.revision, draft.level, ...draft.parts].join("|");
      if (attempt.current?.key !== key) attempt.current = { key, id: crypto.randomUUID() };
      const commandId = attempt.current.id;
      return unwrap(await publishVisibility(scope, target, { ...draft, commandId }));
    },
    onSuccess: () => {
      void invalidateOrgScoped(cache, VISIBILITY_RESOURCE);
      showToast({ message: t("trainings.visibility.saved"), tone: "success" });
    },
    onError: (error) => {
      // A stale revision means the setting moved on: reload it so the next review is of the current one.
      if (visibilityFailure(error).kind === "conflict")
        void invalidateOrgScoped(cache, VISIBILITY_RESOURCE);
    },
  });
  return {
    submit: mutation.mutate,
    isBusy: mutation.isPending,
    failure: mutation.isError ? visibilityFailure(mutation.error) : null,
  };
}
