import { useState } from "react";
import type { ErrorEnvelope } from "@wolbachia/api-client";
import type { MessageKey } from "@wolbachia/i18n";
export function useAdminWriteState() {
  const [isBusy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const [needsReview, setNeedsReview] = useState(false);
  const [fields, setFields] = useState<ErrorEnvelope["fields"]>(undefined);
  function reviewed() {
    setNeedsReview(false);
    setError(null);
  }
  return {
    isBusy,
    setBusy,
    error,
    setError,
    fields,
    setFields,
    needsReview,
    setNeedsReview,
    reviewed,
  };
}
export type AdminWriteState = ReturnType<typeof useAdminWriteState>;
