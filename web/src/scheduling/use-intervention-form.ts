import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, unwrap } from "@wolbachia/api-client";
import type { Schemas } from "@wolbachia/api-client";
import type { MessageKey } from "@wolbachia/i18n";
import { useState } from "react";
import type { SyntheticEvent } from "react";
import { useTranslation } from "react-i18next";
import { useApiClient } from "../api/ApiClientProvider";
import { invalidateOrgScoped } from "../session/org-scoped-query";
import { useSessionIdentity } from "../session/use-session-identity";
import { useToast } from "../ui/toast-context";
import { interventionTypesOptions } from "./scheduling-queries";
import { failureKey } from "./use-scheduling-writes";

export interface InterventionValues {
  type: string;
  other: string;
  product: string;
  source: string;
  from: string;
  to: string;
}

const EMPTY: InterventionValues = {
  type: "",
  other: "",
  product: "",
  source: "",
  from: "",
  to: "",
};
const TEXT_FIELDS = ["type", "product", "source", "from", "to"] as const;

function isComplete(values: InterventionValues, blocks: readonly string[], isOther: boolean) {
  const filled = TEXT_FIELDS.every((field) => values[field].trim() !== "");
  return filled && blocks.length > 0 && (!isOther || values.other.trim() !== "");
}

function useCreateIntervention(onDone: () => void) {
  const { t } = useTranslation();
  const client = useApiClient();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: async (body: Schemas["InterventionRequestRequest"]) =>
      unwrap(await client.POST("/api/v1/third-party-interventions/", { body })),
    onSuccess: async () => {
      await invalidateOrgScoped(queryClient, "interventions");
      showToast({ message: t("scheduling.intervention.saved"), tone: "success" });
      onDone();
    },
  });
}

/** Draft, validation (after the first submit) and the create write of a W32 intervention. */
export function useInterventionForm(onDone: () => void) {
  const types = useQuery(interventionTypesOptions(useApiClient(), useSessionIdentity())).data ?? [];
  const [values, setValues] = useState(EMPTY);
  const [blocks, setBlocks] = useState<string[]>([]);
  const [isTried, setIsTried] = useState(false);
  const create = useCreateIntervention(onDone);
  const isOther = types.find((item) => item.id === values.type)?.is_other === true;
  const isBadRange = values.from !== "" && values.to !== "" && values.to < values.from;
  const body = { type: values.type, product: values.product.trim(), source: values.source.trim() };
  const payload = { ...body, blocks, date_from: values.from, date_to: values.to };
  return {
    types,
    values,
    blocks,
    setBlocks,
    isTried,
    isOther,
    isBadRange,
    create,
    set: (field: keyof InterventionValues, value: string) => {
      setValues((previous) => ({ ...previous, [field]: value }));
    },
    submit: (event: SyntheticEvent) => {
      event.preventDefault();
      setIsTried(true);
      if (!isComplete(values, blocks, isOther) || isBadRange) return;
      create.mutate({ ...payload, other_text: isOther ? values.other.trim() : "" });
    },
  };
}

export type InterventionForm = ReturnType<typeof useInterventionForm>;

/** The failure line of a rejected save: invalid data, or the shared write failure. */
export function interventionFailure(error: unknown): MessageKey {
  return error instanceof ApiError && error.status === 400
    ? "scheduling.intervention.invalid"
    : failureKey(error);
}
