import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { unwrap } from "@wolbachia/api-client";
import type { MessageKey } from "@wolbachia/i18n";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useToast } from "../../ui/toast-context";
import { useLabScope } from "../use-lab-scope";
import { pcrErrorKey } from "./pcr-api";
import type { PcrSample, PcrTarget } from "./pcr-api";

export const PCR_STEPS = 3;

export interface PcrDraft {
  labId: string;
  targets: PcrTarget[];
  notes: string;
  selected: Map<string, PcrSample>;
}

/** What blocks leaving a step (shown in the form notices), or nothing. */
function missingOf(step: number, draft: PcrDraft): MessageKey | undefined {
  if (step === 1 && !draft.labId) return "pcr.wizard.needLab";
  if (step === 1 && draft.targets.length === 0) return "pcr.wizard.needTarget";
  if (step === 2 && draft.selected.size === 0) return "pcr.wizard.needSamples";
  return undefined;
}

function useCreateBatch(draft: PcrDraft, onError: (message: string) => void) {
  const { t } = useTranslation();
  const scope = useLabScope();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: async () =>
      unwrap(
        await scope.client.POST("/api/v1/pcr-batches/", {
          body: {
            external_lab_id: draft.labId,
            targets: draft.targets,
            sample_ids: [...draft.selected.keys()],
            notes: draft.notes.trim(),
          },
        }),
      ),
    onSuccess: (batch) => {
      void queryClient.invalidateQueries();
      showToast({ message: t("pcr.wizard.created", { code: batch.code }), tone: "success" });
      void navigate({ to: "/lab/pcr/$code", params: { code: batch.code } });
    },
    onError: (caught) => {
      onError(t(pcrErrorKey(caught)));
    },
  });
}

/** "Nueva prueba": laboratory and targets, samples, review; Back keeps every answer. */
export function usePcrWizard() {
  const { t } = useTranslation();
  const [step, setStep] = useState(1);
  const [draft, setDraft] = useState<PcrDraft>({
    labId: "",
    targets: ["wolbachia"],
    notes: "",
    selected: new Map(),
  });
  const [problem, setProblem] = useState<string>();
  const create = useCreateBatch(draft, setProblem);
  const update = (patch: Partial<PcrDraft>) => {
    setDraft((current) => ({ ...current, ...patch }));
  };
  const next = () => {
    const missing = missingOf(step, draft);
    setProblem(missing && t(missing));
    if (missing) return;
    if (step === PCR_STEPS) create.mutate();
    else setStep(step + 1);
  };
  const back = () => {
    setProblem(undefined);
    setStep(Math.max(1, step - 1));
  };
  return { step, draft, update, problem, next, back, isCreating: create.isPending };
}

export type PcrWizard = ReturnType<typeof usePcrWizard>;
