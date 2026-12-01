import { useState } from "react";
import type { SyntheticEvent } from "react";
import type { VoidResult } from "./submit-void";
import { useVoidRequest } from "./use-void-request";
import type { VoidLimits } from "./void-limits";
import { useVoidReasons } from "./use-void-reasons";
import { sendOtherChoice, useVoidText } from "./use-void-text";

export interface VoidChoice {
  reasonCode: string;
  reason: string;
}

interface VoidFormOptions {
  limits: VoidLimits;
  submit: (choice: VoidChoice) => Promise<VoidResult>;
  onVoided: () => void;
  reasonPolicy?: "catalog" | "required-note";
}

function useReasonSelection() {
  const [reasonCode, setReasonCode] = useState("");
  const [hasSelectionError, setSelectionError] = useState(false);
  return {
    reasonCode,
    hasSelectionError,
    clearSelection: () => {
      setReasonCode("");
    },
    requireSelection: () => {
      setSelectionError(true);
    },
    chooseReason: (code: string) => {
      setReasonCode(code);
      setSelectionError(false);
    },
  };
}

interface FormActionsOptions {
  catalog: ReturnType<typeof useVoidReasons>;
  selection: ReturnType<typeof useReasonSelection>;
  text: ReturnType<typeof useVoidText>;
  request: ReturnType<typeof useVoidRequest>;
  requiresNote: boolean;
}

function handleChoiceSubmit(event: SyntheticEvent, options: FormActionsOptions) {
  event.preventDefault();
  const { catalog, selection, text, request } = options;
  if (request.status.kind === "busy" || catalog.isCatalogBlocked) return;
  const selected = catalog.items.find((item) => item.code === selection.reasonCode);
  if (selected === undefined) {
    selection.requireSelection();
    return;
  }
  const needsNote = selected.is_other || options.requiresNote;
  const choice = { reasonCode: selected.code, reason: needsNote ? text.normalized : "" };
  if (needsNote) sendOtherChoice(request, choice, text.minLength);
  else void request.send(choice);
}

function formActions(options: FormActionsOptions) {
  const { catalog, selection, request } = options;
  const isLocked = isCaptureLocked(options);
  return {
    isOther:
      options.requiresNote ||
      catalog.items.find((item) => item.code === selection.reasonCode)?.is_other === true,
    isBusy: request.status.kind === "busy",
    isCaptureLocked: isLocked,
    setReason: (reason: string) => {
      if (!isLocked) options.text.setReason(reason);
    },
    handleSubmit: (event: SyntheticEvent) => {
      handleChoiceSubmit(event, options);
    },
    chooseReason: (code: string) => {
      if (request.status.kind === "busy" || isLocked) return;
      selection.chooseReason(code);
      request.reset();
    },
  };
}

function isCaptureLocked(options: FormActionsOptions): boolean {
  const status = options.request.status;
  const hasUncertainResult = status.kind === "failed" && status.failure.kind === "service";
  return options.requiresNote && (status.kind === "busy" || hasUncertainResult);
}

/** Catalog selection and Other's free-text validation share one submit boundary. */
export function useVoidForm({
  limits,
  submit,
  onVoided,
  reasonPolicy = "catalog",
}: VoidFormOptions) {
  const catalog = useVoidReasons();
  const selection = useReasonSelection();
  const request = useVoidRequest(submit, onVoided, () => {
    selection.clearSelection();
    catalog.refreshCatalog();
  });
  const text = useVoidText(limits, request);
  const requiresNote = reasonPolicy === "required-note";
  const isSubmitBlocked =
    catalog.isCatalogBlocked ||
    (requiresNote && (!selection.reasonCode || text.count < text.minLength));
  return {
    ...catalog,
    ...selection,
    ...text,
    ...formActions({ catalog, selection, text, request, requiresNote }),
    isSubmitBlocked,
  };
}

export type VoidForm = ReturnType<typeof useVoidForm>;
