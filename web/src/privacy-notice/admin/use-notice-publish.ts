import { ApiError } from "@wolbachia/api-client";
import type { MessageKey } from "@wolbachia/i18n";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useApiClient } from "../../api/ApiClientProvider";
import { reportSessionError } from "../../session/session-events";
import { invalidateOrgScoped } from "../../session/org-scoped-query";
import { useToast } from "../../ui/toast-context";
import { EMPTY_NOTICE_DRAFT, publishNotice } from "./notice-admin-requests";
import type { NoticeDraft } from "./notice-admin-requests";

const ERROR_KEYS: Readonly<Record<string, MessageKey>> = {
  privacy_notice_version_exists: "privacyNotice.admin.errorExists",
  before_current_version: "privacyNotice.admin.errorBeforeCurrent",
};

/** Message key of a failed publish: a known code says what to fix, anything else is generic. */
export function publishErrorKey(error: unknown): MessageKey {
  const codes =
    error instanceof ApiError
      ? [
          error.code,
          ...Object.values(error.envelope?.fields ?? {})
            .flat()
            .map((field) => field.code),
        ]
      : [];
  for (const code of codes) {
    const key = ERROR_KEYS[code];
    if (key !== undefined) return key;
  }
  return "privacyNotice.admin.errorGeneric";
}

function usePublishMutation(successMessage: string, onSaved: () => void) {
  const client = useApiClient();
  const cache = useQueryClient();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: (current: NoticeDraft) => publishNotice(client, current),
    onSuccess: () => {
      void invalidateOrgScoped(cache, "privacy-notice");
      showToast({ message: successMessage, tone: "success" });
      onSaved();
    },
    onError: (error) => {
      reportSessionError(error, cache);
    },
  });
}

export function useNoticePublish(successMessage: string) {
  const [draft, setDraft] = useState<NoticeDraft>(EMPTY_NOTICE_DRAFT);
  const mutation = usePublishMutation(successMessage, () => {
    setDraft(EMPTY_NOTICE_DRAFT);
  });
  return {
    draft,
    patch: (next: Partial<NoticeDraft>) => {
      setDraft((current) => ({ ...current, ...next }));
    },
    reset: () => {
      setDraft(EMPTY_NOTICE_DRAFT);
      mutation.reset();
    },
    canSubmit: draft.version.trim() !== "" && draft.bodyEs.trim() !== "",
    submit: (onDone: () => void) => {
      mutation.mutate(draft, { onSuccess: onDone });
    },
    isBusy: mutation.isPending,
    errorKey: mutation.isError ? publishErrorKey(mutation.error) : undefined,
  };
}
