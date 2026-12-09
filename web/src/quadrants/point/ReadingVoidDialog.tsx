import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useApiClient } from "../../api/ApiClientProvider";
import { invalidateOrgScoped } from "../../session/org-scoped-query";
import { useSessionGuard } from "../../session/use-session-guard";
import { submitVoid, useVoidLimits, VoidDialog } from "../../void";
import type { VoidChoice } from "../../void";
import { GEOGRAPHY } from "../geography/geography-query";

/** Sends `POST /readings/{id}/void/`; a voided reading is refreshed everywhere the point shows it. */
function useSubmitReadingVoid(readingId: string) {
  const client = useApiClient();
  const queryClient = useQueryClient();
  const begin = useSessionGuard();
  return async (choice: VoidChoice) => {
    const guard = begin();
    const result = await submitVoid(
      queryClient,
      () =>
        client.POST("/api/v1/readings/{id}/void/", {
          params: { path: { id: readingId } },
          body: { reason_code: choice.reasonCode, reason: choice.reason },
          signal: guard.signal,
        }),
      guard.isStale,
    );
    if (result.ok) await invalidateOrgScoped(queryClient, GEOGRAPHY);
    return result;
  };
}

interface Props {
  readingId: string;
  /** Code of the ovitrap that was checked, shown in the title. */
  record: string;
  onClose: () => void;
}

/** A supervisor voids an accepted reading: it stays on record, struck through, with its reason (#431). */
export function ReadingVoidDialog({ readingId, record, onClose }: Props) {
  const { t } = useTranslation();
  const limits = useVoidLimits();
  const submit = useSubmitReadingVoid(readingId);
  return (
    <VoidDialog
      record={record}
      consequence={t("pointPage.reading.voidConsequence")}
      limits={limits}
      submit={submit}
      onVoided={onClose}
      onCancel={onClose}
    />
  );
}
