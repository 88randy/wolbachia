import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { invalidateOrgScoped } from "../../session/org-scoped-query";
import { useToast } from "../../ui/toast-context";
import { useRegScope } from "../use-reg-list";
import { exportJobErrorKey } from "./export-job-error";
import { reviseExport } from "./export-job-query";

/** The backend's length rule for the reason of a revision (`ExportRevisionWriteSerializer`). */
export const REVISION_REASON_MIN = 10;
export const REVISION_REASON_MAX = 1000;

/**
 * One revision of a ready or expired file: the reason is required, the original is kept, and the
 * new job opens on its own page where its progress polls. A refusal keeps the reason on screen.
 */
export function useExportRevise(jobId: string) {
  const { t } = useTranslation();
  const scope = useRegScope();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [reason, setReason] = useState("");
  const save = useMutation({
    mutationFn: () => reviseExport(scope, jobId, reason.trim()),
    onSuccess: async (started) => {
      await invalidateOrgScoped(queryClient, "regulatory");
      showToast({ message: t("regulatory.exportJob.reviseStarted"), tone: "success" });
      await navigate({ to: "/regulatory/exports/$jobId", params: { jobId: started.job_id } });
    },
  });
  return {
    reason,
    setReason,
    canSubmit: reason.trim().length >= REVISION_REASON_MIN,
    isBusy: save.isPending,
    failure: save.error === null ? undefined : exportJobErrorKey(save.error),
    submit: (close: () => void) => {
      save.mutate(undefined, { onSuccess: close });
    },
    reset: () => {
      setReason("");
      save.reset();
    },
  };
}
