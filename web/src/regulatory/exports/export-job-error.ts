import { ApiError } from "@wolbachia/api-client";
import type { MessageKey } from "@wolbachia/i18n";
import { tableErrorKey } from "../../data-table/table-error";

const EXPORT_ERRORS: Readonly<Record<string, MessageKey>> = {
  export_not_revisable: "regulatory.exportJob.errorNotRevisable",
  export_not_ready: "regulatory.exportJob.errorNotReady",
  export_expired: "regulatory.exportJob.errorExpired",
  export_failed: "regulatory.exportJob.errorFailed",
};

/** The API sends a code, never text: each export code has its own message and next step. */
export function exportJobErrorKey(error: unknown): MessageKey {
  if (error instanceof ApiError) {
    const key = EXPORT_ERRORS[error.code];
    if (key !== undefined) return key;
  }
  return error instanceof ApiError || error instanceof TypeError
    ? tableErrorKey(error)
    : "regulatory.exportJob.errorGeneric";
}
