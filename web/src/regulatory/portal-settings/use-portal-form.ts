import { unwrap } from "@wolbachia/api-client";
import { useState } from "react";
import type { PortalConfiguration } from "../reg-queries";
import { useRegAction } from "../use-reg-action";
import { useRegScope } from "../use-reg-list";
import {
  fieldProblems,
  isConflict,
  toBody,
  toDraft,
  withDownload,
  withIndicator,
} from "./portal-config";
import type { DownloadDraft, Indicator, PortalDraft, Report } from "./portal-config";

function useSave(draft: PortalDraft, revision: number) {
  const { client } = useRegScope();
  return useRegAction({
    successKey: "regulatory.common.saved",
    run: async (_input: null, signal) =>
      unwrap(
        await client.PUT("/api/v1/portal-settings/update/", {
          body: toBody(draft, revision),
          signal,
        }),
      ),
  });
}

/** State and save of the portal configuration form. The loaded `revision` travels with the save. */
export function usePortalForm(initial: PortalConfiguration) {
  const [draft, setDraft] = useState(() => toDraft(initial));
  const action = useSave(draft, initial.revision);
  const patch = (changes: Partial<PortalDraft>) => {
    setDraft((current) => ({ ...current, ...changes }));
  };
  return {
    draft,
    patch,
    toggleIndicator: (code: Indicator, isOn: boolean) => {
      patch({ indicators: withIndicator(draft.indicators, code, isOn) });
    },
    setDownload: (report: Report, change: Partial<DownloadDraft> | null) => {
      patch({ downloads: withDownload(draft.downloads, report, change) });
    },
    action,
    problems: fieldProblems(action.error),
    hasConflict: isConflict(action.error),
    needsIndicator: draft.enabled && draft.indicators.length === 0,
  };
}

export type PortalForm = ReturnType<typeof usePortalForm>;
