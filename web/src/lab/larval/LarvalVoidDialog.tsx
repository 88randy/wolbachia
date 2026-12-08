import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useApiClient } from "../../api/ApiClientProvider";
import { useSessionGuard } from "../../session/use-session-guard";
import { submitVoid, useVoidLimits, VoidDialog } from "../../void";
import type { VoidChoice } from "../../void";
import { invalidateLarval } from "./larval-query";
import type { LarvalSurvey } from "./larval-query";

/** Sends the void with its required reason and refreshes every larval read on success. */
function useVoidSurvey(survey: LarvalSurvey) {
  const client = useApiClient();
  const queryClient = useQueryClient();
  const begin = useSessionGuard();
  return async ({ reason }: VoidChoice) => {
    const guard = begin();
    const call = () =>
      client.POST("/api/v1/larval-surveys/{id}/void/", {
        params: { path: { id: survey.id } },
        body: { reason },
        signal: guard.signal,
      });
    const result = await submitVoid(queryClient, call, guard.isStale);
    if (result.ok) await invalidateLarval(queryClient);
    return result;
  };
}

/** Void with a required reason: the survey stays, marked, and stops counting in the indices. */
export function LarvalVoidDialog({
  survey,
  onClose,
}: {
  survey: LarvalSurvey;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <VoidDialog
      record={survey.code}
      reasonPolicy="required-note"
      consequence={t("larval.void.consequence")}
      limits={useVoidLimits()}
      submit={useVoidSurvey(survey)}
      onVoided={onClose}
      onCancel={onClose}
    />
  );
}
