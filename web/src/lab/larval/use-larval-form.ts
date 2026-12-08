import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ApiError, unwrap } from "@wolbachia/api-client";
import type { MessageKey } from "@wolbachia/i18n";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { tableErrorKey } from "../../data-table/table-error";
import { useToast } from "../../ui/toast-context";
import { useLabScope } from "../use-lab-scope";
import { draftErrors, EMPTY_DRAFT, toWriteRequest } from "./larval-draft";
import type { DraftErrors, DraftField, LarvalDraft } from "./larval-draft";
import { invalidateLarval } from "./larval-query";

const MODULE_DISABLED = "module_disabled";

function failureKeyOf(error: unknown): MessageKey {
  if (error instanceof ApiError && error.code === MODULE_DISABLED) return "larval.form.moduleOff";
  return tableErrorKey(error);
}

function useSaveSurvey(protocol: string, onSaved: () => void) {
  const { t } = useTranslation();
  const { client } = useLabScope();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: async (draft: LarvalDraft) =>
      unwrap(
        await client.POST("/api/v1/larval-surveys/", { body: toWriteRequest(draft, protocol) }),
      ),
    onSuccess: async () => {
      await invalidateLarval(queryClient);
      showToast({ message: t("larval.form.saved"), tone: "success" });
      onSaved();
    },
  });
}

/** One explicit save: the draft stays on screen when the server refuses. */
export function useLarvalForm(protocol: string) {
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [errors, setErrors] = useState<DraftErrors>({});
  const save = useSaveSurvey(protocol, () => {
    setDraft(EMPTY_DRAFT);
  });
  return {
    draft,
    errors,
    isBusy: save.isPending,
    failure: save.error === null ? undefined : failureKeyOf(save.error),
    set: (field: DraftField, value: string) => {
      setDraft((previous) => ({ ...previous, [field]: value }));
    },
    submit: (close: () => void) => {
      const found = draftErrors(draft);
      setErrors(found);
      if (Object.keys(found).length === 0) save.mutate(draft, { onSuccess: close });
    },
    reset: () => {
      setDraft(EMPTY_DRAFT);
      setErrors({});
      save.reset();
    },
  };
}

export type LarvalForm = ReturnType<typeof useLarvalForm>;
