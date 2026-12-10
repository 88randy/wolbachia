import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ApiError, unwrap } from "@wolbachia/api-client";
import type { Schemas } from "@wolbachia/api-client";
import type { MessageKey } from "@wolbachia/i18n";
import { useState } from "react";
import { useApiClient } from "../../api/ApiClientProvider";
import { invalidateOrgScoped } from "../../session/org-scoped-query";
import { GEOGRAPHY } from "../geography/geography-query";

export type QuadrantImport = Schemas["QuadrantImport"];

/** File-level refusals of the upload (`fields.file[0].code`) and apply conflicts. */
const FAILURE_KEYS: Record<string, MessageKey> = {
  import_too_large: "mapEditor.import.tooLarge",
  import_format_invalid: "mapEditor.import.formatInvalid",
  import_crs_unsupported: "mapEditor.import.crsUnsupported",
  import_empty: "mapEditor.import.empty",
  quadrant_revision_conflict: "mapEditor.import.revisionConflict",
  quadrant_import_not_applicable: "mapEditor.import.notApplicable",
};

function fileError(error: unknown) {
  return error instanceof ApiError ? error.envelope?.fields?.["file"]?.[0] : undefined;
}

export function importFailureKey(error: unknown): MessageKey {
  if (!(error instanceof ApiError)) return "errors.api.generic";
  return FAILURE_KEYS[fileError(error)?.code ?? error.code] ?? "errors.api.generic";
}

/** `max_features` of `import_too_large`, for its message. */
export function importFailureLimit(error: unknown): number {
  const limit = fileError(error)?.params["max_features"];
  return typeof limit === "number" ? limit : 0;
}

interface Upload {
  center: string;
  file: File;
  codeProperty: string;
}

function uploadForm({ center, file, codeProperty }: Upload) {
  const form = new FormData();
  form.set("center", center);
  form.set("file", file);
  form.set("code_property", codeProperty);
  return form;
}

function useStage(onStaged: (staged: QuadrantImport) => void) {
  const client = useApiClient();
  return useMutation({
    mutationFn: async (upload: Upload) =>
      unwrap(
        await client.POST("/api/v1/quadrant-imports/", {
          // The multipart body is built by the serializer; this only satisfies the generated type.
          body: {
            center: upload.center,
            file: upload.file.name,
            code_property: upload.codeProperty,
          },
          bodySerializer: () => uploadForm(upload),
        }),
      ),
    onSuccess: onStaged,
  });
}

function useApply(onApplied: (applied: QuadrantImport) => void) {
  const client = useApiClient();
  const cache = useQueryClient();
  return useMutation({
    mutationFn: async (target: QuadrantImport) =>
      unwrap(
        await client.POST("/api/v1/quadrant-imports/{id}/apply/", {
          params: { path: { id: target.id } },
          body: { expected_revision: target.revision },
        }),
      ),
    onSuccess: async (applied) => {
      onApplied(applied);
      await invalidateOrgScoped(cache, GEOGRAPHY);
    },
  });
}

/** Upload validates only (nothing is created); apply creates every quadrant or none. */
export function useQuadrantImport() {
  const [preview, setPreview] = useState<QuadrantImport | null>(null);
  const stage = useStage(setPreview);
  const apply = useApply(setPreview);
  return {
    preview,
    stage,
    apply,
    reset: () => {
      setPreview(null);
      stage.reset();
      apply.reset();
    },
  };
}

export type QuadrantImportFlow = ReturnType<typeof useQuadrantImport>;
