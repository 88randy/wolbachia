import { useMutation, useQueryClient } from "@tanstack/react-query";
import { unwrap } from "@wolbachia/api-client";
import type { SubmitEvent } from "react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useToast } from "../../ui/toast-context";
import { useLabScope } from "../use-lab-scope";
import { pcrErrorKey } from "./pcr-api";
import type { ExternalLab } from "./pcr-api";

type LabValues = Pick<ExternalLab, "name" | "contact" | "address">;

function useSaveLab(lab: ExternalLab | undefined, onDone: (lab: ExternalLab) => void) {
  const { t } = useTranslation();
  const scope = useLabScope();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: async (values: LabValues) => {
      const body = {
        name: values.name.trim(),
        contact: values.contact.trim(),
        address: values.address.trim(),
        is_active: lab?.is_active ?? true,
      };
      if (lab)
        return unwrap(
          await scope.client.PATCH("/api/v1/external-labs/{id}/", {
            params: { path: { id: lab.id } },
            body,
          }),
        );
      return unwrap(await scope.client.POST("/api/v1/external-labs/", { body }));
    },
    onSuccess: (saved) => {
      void queryClient.invalidateQueries();
      showToast({ message: t("pcr.labs.saved"), tone: "success" });
      onDone(saved);
    },
  });
}

/** The lab form state: a name is required; a server refusal shows on the name field. */
export function useLabForm(lab: ExternalLab | undefined, onDone: (lab: ExternalLab) => void) {
  const { t } = useTranslation();
  const [values, setValues] = useState<LabValues>({
    name: lab?.name ?? "",
    contact: lab?.contact ?? "",
    address: lab?.address ?? "",
  });
  const save = useSaveLab(lab, onDone);
  return {
    values,
    isPending: save.isPending,
    error: save.error ? t(pcrErrorKey(save.error)) : undefined,
    set: (key: keyof LabValues, value: string) => {
      setValues((current) => ({ ...current, [key]: value }));
      if (key === "name") save.reset();
    },
    submit: (event: SubmitEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (values.name.trim()) save.mutate(values);
    },
  };
}
