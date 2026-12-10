import { unwrap } from "@wolbachia/api-client";
import { useState } from "react";
import { useOrganizationTimeZone } from "../../format/use-time-zone";
import { endOfDayInstant, startOfDayInstant } from "../toolbar/date-range";
import { useRegAction } from "../use-reg-action";
import { useRegScope } from "../use-reg-list";

export interface TransferDraft {
  institution: string;
  center: string;
  quadrant: string;
  from: string | undefined;
  to: string | undefined;
  reference: string;
}

const EMPTY: TransferDraft = {
  institution: "",
  center: "",
  quadrant: "",
  from: undefined,
  to: undefined,
  reference: "",
};

function isComplete(draft: TransferDraft, from: string | undefined, until: string | undefined) {
  const hasText = draft.institution.trim() !== "" && draft.reference.trim() !== "";
  return hasText && draft.center !== "" && !!from && !!until;
}

interface CreateInput {
  draft: TransferDraft;
  validFrom: string | undefined;
  validUntil: string | undefined;
}

function useCreateTransfer({ draft, validFrom, validUntil }: CreateInput) {
  const scope = useRegScope();
  return useRegAction({
    successKey: "regulatory.transfers.created",
    run: async (_input: null, signal) =>
      unwrap(
        await scope.client.POST("/api/v1/data-transfers/", {
          body: {
            recipient_institution: draft.institution.trim(),
            center_id: draft.center,
            quadrant_id: draft.quadrant === "" ? null : draft.quadrant,
            valid_from: validFrom ?? "",
            valid_until: validUntil ?? "",
            // No `fields`: the backend names the national ID by country (`rfc` in Mexico, issue 462).
            reference: draft.reference.trim(),
          },
          signal,
        }),
      ),
  });
}

/** New authorization: every record is picked by name, the validity with a calendar. */
export function useTransferForm() {
  const timeZone = useOrganizationTimeZone();
  const [draft, setDraft] = useState<TransferDraft>(EMPTY);
  const validFrom = draft.from === undefined ? undefined : startOfDayInstant(draft.from, timeZone);
  const validUntil = endOfDayInstant(draft.to ?? draft.from ?? "", timeZone);
  const action = useCreateTransfer({ draft, validFrom, validUntil });
  return {
    scope: useRegScope(),
    draft,
    action,
    canSubmit: isComplete(draft, validFrom, validUntil),
    patch: (next: Partial<TransferDraft>) => {
      setDraft((current) => ({ ...current, ...next }));
    },
    reset: () => {
      setDraft(EMPTY);
      action.reset();
    },
  };
}

export type TransferForm = ReturnType<typeof useTransferForm>;
