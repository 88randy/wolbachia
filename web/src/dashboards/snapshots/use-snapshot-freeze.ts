import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ApiError, unwrap } from "@wolbachia/api-client";
import type { MessageKey } from "@wolbachia/i18n";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { tableErrorKey } from "../../data-table/table-error";
import { useLabScope } from "../../lab/use-lab-scope";
import { useToast } from "../../ui/toast-context";
import { draftErrors, EMPTY_DRAFT, toFreezeRequest } from "./snapshot-draft";
import type { DraftErrors, DraftField, SnapshotDraft } from "./snapshot-draft";
import { invalidateSnapshots } from "./snapshot-query";

const BUSY = "administration_in_progress";

/**
 * The organization's configuration is locked while another change runs: the API answers 429
 * `administration_in_progress`. It is retryable, so the draft stays and the message says so.
 */
function failureKeyOf(error: unknown): MessageKey {
  if (error instanceof ApiError) {
    if (error.code === BUSY) return "snapshots.form.busy";
    if (error.envelope?.fields?.["epi_week"] !== undefined)
      return "snapshots.form.invalidWeekForYear";
  }
  return tableErrorKey(error);
}

function useFreezeMutation(onSaved: () => void) {
  const { t } = useTranslation();
  const { client } = useLabScope();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: async (draft: SnapshotDraft) =>
      unwrap(await client.POST("/api/v1/metric-snapshots/", { body: toFreezeRequest(draft) })),
    onSuccess: async (snapshot) => {
      await invalidateSnapshots(queryClient);
      showToast({
        message: t("snapshots.form.saved", { revision: snapshot.revision }),
        tone: "success",
      });
      onSaved();
    },
  });
}

/** One explicit freeze: the draft stays on screen when the server refuses or is busy. */
export function useSnapshotFreeze() {
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [errors, setErrors] = useState<DraftErrors>({});
  const freeze = useFreezeMutation(() => {
    setDraft(EMPTY_DRAFT);
  });
  return {
    draft,
    errors,
    isBusy: freeze.isPending,
    failure: freeze.error === null ? undefined : failureKeyOf(freeze.error),
    set: (field: DraftField, value: string) => {
      setDraft((previous) => ({
        ...previous,
        [field]: value,
        // A quadrant belongs to one center: changing the center drops it.
        ...(field === "center" ? { quadrant: "" } : {}),
      }));
    },
    submit: (close: () => void) => {
      const found = draftErrors(draft);
      setErrors(found);
      if (Object.keys(found).length === 0) freeze.mutate(draft, { onSuccess: close });
    },
    reset: () => {
      setDraft(EMPTY_DRAFT);
      setErrors({});
      freeze.reset();
    },
  };
}

export type SnapshotFreeze = ReturnType<typeof useSnapshotFreeze>;
