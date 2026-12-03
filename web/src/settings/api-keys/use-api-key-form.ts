import { useMutation, useQueryClient } from "@tanstack/react-query";
import { unwrap } from "@wolbachia/api-client";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useOrganizationTimeZone } from "../../format/use-time-zone";
import { endOfDayInstant, startOfDayInstant } from "../../regulatory/toolbar/date-range";
import { useRegScope } from "../../regulatory/use-reg-list";
import { invalidateOrgScoped } from "../../session/org-scoped-query";
import { reportSessionError } from "../../session/session-events";
import { useToast } from "../../ui/toast-context";
import { API_KEY_ENDPOINTS } from "./api-keys-queries";
import type { CreatedKey } from "./ApiKeySecretDialog";

export interface ApiKeyDraft {
  institution: string;
  center: string;
  quadrant: string;
  endpoints: readonly string[];
  limit: string;
  from: string | undefined;
  to: string | undefined;
}

const EMPTY: ApiKeyDraft = {
  institution: "",
  center: "",
  quadrant: "",
  endpoints: [],
  limit: "1000",
  from: undefined,
  to: undefined,
};

function isComplete(draft: ApiKeyDraft, from: string | undefined, until: string | undefined) {
  const limit = Number(draft.limit);
  const hasScope = draft.institution.trim() !== "" && draft.center !== "";
  const hasLimit = Number.isInteger(limit) && limit > 0;
  return hasScope && draft.endpoints.length > 0 && hasLimit && !!from && !!until;
}

function useDraft() {
  const [draft, setDraft] = useState<ApiKeyDraft>(EMPTY);
  const patch = (next: Partial<ApiKeyDraft>) => {
    setDraft((current) => ({ ...current, ...next }));
  };
  const toggle = (code: string) => {
    setDraft((current) => ({
      ...current,
      endpoints: current.endpoints.includes(code)
        ? current.endpoints.filter((item) => item !== code)
        : [...current.endpoints, code],
    }));
  };
  return {
    draft,
    patch,
    toggle,
    reset: () => {
      setDraft(EMPTY);
    },
  };
}

interface CreateInput {
  draft: ApiKeyDraft;
  validFrom: string | undefined;
  validUntil: string | undefined;
  onCreated: (created: CreatedKey) => void;
}

function keyBody({ draft, validFrom, validUntil }: CreateInput) {
  return {
    institution: draft.institution.trim(),
    center_id: draft.center,
    quadrant_id: draft.quadrant === "" ? null : draft.quadrant,
    endpoints: API_KEY_ENDPOINTS.filter((code) => draft.endpoints.includes(code)),
    rate_limit_per_day: Number(draft.limit),
    valid_from: validFrom ?? "",
    valid_until: validUntil ?? "",
  };
}

// The mutation returns nothing: the secret must not sit in the query client's mutation cache.
function useCreateKey(input: CreateInput) {
  const { t } = useTranslation();
  const scope = useRegScope();
  const cache = useQueryClient();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: async () => {
      const body = keyBody(input);
      const answer = unwrap(await scope.client.POST("/api/v1/api-keys/", { body }));
      input.onCreated({ institution: answer.institution, secret: answer.secret });
    },
    onSuccess: () => {
      void invalidateOrgScoped(cache, "regulatory");
      showToast({ message: t("apiKeys.created"), tone: "success" });
    },
    onError: (error) => {
      reportSessionError(error, cache);
    },
  });
}

/** New key: zone, data and validity are picked, never typed. The secret goes to `onCreated`. */
export function useApiKeyForm(onCreated: (created: CreatedKey) => void) {
  const timeZone = useOrganizationTimeZone();
  const state = useDraft();
  const { draft } = state;
  const validFrom = draft.from === undefined ? undefined : startOfDayInstant(draft.from, timeZone);
  const validUntil = endOfDayInstant(draft.to ?? draft.from ?? "", timeZone);
  const mutation = useCreateKey({ draft, validFrom, validUntil, onCreated });
  return {
    ...state,
    scope: useRegScope(),
    mutation,
    canSubmit: isComplete(draft, validFrom, validUntil),
  };
}

export type ApiKeyForm = ReturnType<typeof useApiKeyForm>;
