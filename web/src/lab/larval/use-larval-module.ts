import { useMutation, useQueryClient } from "@tanstack/react-query";
import { unwrap } from "@wolbachia/api-client";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { tableErrorKey } from "../../data-table/table-error";
import { useToast } from "../../ui/toast-context";
import { useLabScope } from "../use-lab-scope";
import { invalidateLarval } from "./larval-query";
import type { LarvalModuleState } from "./larval-query";

/** What the settings sheet edits: the gate and the adopted metric codes. */
export interface ModuleDraft {
  enabled: boolean;
  adopted: readonly string[];
}

export const draftOfModule = (state: LarvalModuleState): ModuleDraft => ({
  enabled: state.enabled,
  adopted: state.adopted_metrics,
});

function useSaveModule() {
  const { t } = useTranslation();
  const { client } = useLabScope();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: async (draft: ModuleDraft) =>
      unwrap(
        await client.POST("/api/v1/larval-module/", {
          body: { enabled: draft.enabled, adopted_metrics: [...draft.adopted] },
        }),
      ),
    onSuccess: async () => {
      await invalidateLarval(queryClient);
      showToast({ message: t("larval.module.saved"), tone: "success" });
    },
  });
}

/** The edited draft stays local until saved; without edits the sheet shows the server state. */
export function useLarvalModuleForm(server: LarvalModuleState | undefined) {
  const [edited, setEdited] = useState<ModuleDraft>();
  const save = useSaveModule();
  const draft = edited ?? (server === undefined ? undefined : draftOfModule(server));
  return {
    draft,
    isBusy: save.isPending,
    failure: save.error === null ? undefined : tableErrorKey(save.error),
    setEnabled: (enabled: boolean) => {
      if (draft !== undefined) setEdited({ ...draft, enabled });
    },
    toggleMetric: (code: string, isOn: boolean) => {
      if (draft === undefined) return;
      const rest = draft.adopted.filter((adopted) => adopted !== code);
      setEdited({ ...draft, adopted: isOn ? [...rest, code] : rest });
    },
    submit: (close: () => void) => {
      if (draft !== undefined) save.mutate(draft, { onSuccess: close });
    },
    reset: () => {
      setEdited(undefined);
      save.reset();
    },
    isDirty: edited !== undefined,
  };
}
