import type { ReactNode } from "react";
import type { MessageKey } from "@wolbachia/i18n";
import { RiskImportFileStep } from "./RiskImportFileStep";
import { RiskImportPreviewStep } from "./RiskImportPreviewStep";
import { RiskImportSourceStep } from "./RiskImportSourceStep";
import type { RiskImport } from "./use-risk-import";

export interface ImportStep {
  title: MessageKey;
  hint: MessageKey;
  content: ReactNode;
  /** Omitted on the first step. */
  back?: () => void;
  next: () => void;
  nextLabel: MessageKey;
  /** Why Next is blocked (a key), or undefined when it may run. */
  blocked?: MessageKey | undefined;
  isBusy: boolean;
}

export function canApplyPreview(flow: RiskImport): boolean {
  return flow.isValid && flow.rows.length > 0 && flow.errors.length === 0;
}

function sourceStep(flow: RiskImport): ImportStep {
  return {
    title: "scheduling.import.step1",
    hint: "scheduling.import.step1Hint",
    content: <RiskImportSourceStep flow={flow} />,
    next: () => {
      flow.setStep(2);
    },
    nextLabel: "common.actions.next",
    isBusy: false,
  };
}

function fileStep(flow: RiskImport): ImportStep {
  return {
    title: "scheduling.import.step2",
    hint: "scheduling.import.step2Hint",
    content: <RiskImportFileStep flow={flow} />,
    back: () => {
      if (!flow.send.isPending) flow.setStep(1);
    },
    next: () => {
      if (flow.file && !flow.send.isPending) flow.send.mutate(flow.file);
    },
    nextLabel: "scheduling.import.preview",
    blocked: flow.file === null ? "scheduling.import.needFile" : undefined,
    isBusy: flow.send.isPending,
  };
}

/** The last step opens the confirmation (`confirm`); nothing changes before it. */
function previewStep(flow: RiskImport, confirm: () => void): ImportStep {
  const canApply = canApplyPreview(flow);
  return {
    title: "scheduling.import.step3",
    hint: "scheduling.import.step3Hint",
    content: <RiskImportPreviewStep flow={flow} />,
    back: () => {
      if (!flow.apply.isPending) flow.reset();
    },
    next: () => {
      if (canApply && !flow.apply.isPending) confirm();
    },
    nextLabel: "scheduling.import.apply",
    blocked: canApply ? undefined : "scheduling.import.step3Hint",
    isBusy: flow.apply.isPending,
  };
}

/** The three steps of the W27 import: where the list comes from, the file, the preview. */
export function importStep(flow: RiskImport, confirm: () => void): ImportStep {
  if (flow.step === 1) return sourceStep(flow);
  if (flow.step === 2) return fileStep(flow);
  return previewStep(flow, confirm);
}
