import { useMutation } from "@tanstack/react-query";
import { unwrap } from "@wolbachia/api-client";
import type { MessageKey } from "@wolbachia/i18n";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useLabScope } from "../use-lab-scope";
import { pcrErrorKey } from "./pcr-api";
import type { PcrDetail, PcrOutcome, PcrPreview, PcrResultRow, PcrTarget } from "./pcr-api";

type Serotype = PcrResultRow["serotype"];

/** The rows of a clean preview, as the results request takes them. */
function readyRows(preview: PcrPreview | undefined): PcrResultRow[] {
  return (preview?.rows ?? [])
    .filter((row) => row.problems.length === 0)
    .map((row) => ({
      sample_id: row.sample_id ?? "",
      target: row.target as PcrTarget,
      outcome: row.outcome as PcrOutcome,
      serotype: row.serotype as Serotype,
      ct_value: row.ct_value,
    }));
}

/** CSV results: the server checks the file first (preview); only a clean preview can be applied. */
export function useCsvResults(batch: PcrDetail) {
  const [preview, setPreview] = useState<PcrPreview>();
  const [problem, setProblem] = useState<string>();
  const check = useFileCheck(batch, setPreview, setProblem);
  const rows = readyRows(preview);
  const hasErrors = (preview?.error_count ?? 0) > 0;
  return {
    preview: preview?.file_error ? undefined : preview,
    problem,
    isChecking: check.isPending,
    rows,
    canApply: !hasErrors && rows.length > 0,
    hasErrors,
    read: (file: File) => {
      void file.text().then((content) => {
        check.mutate(content);
      });
    },
  };
}

function useFileCheck(
  batch: PcrDetail,
  setPreview: (preview: PcrPreview) => void,
  setProblem: (problem: string | undefined) => void,
) {
  const { t } = useTranslation();
  const scope = useLabScope();
  return useMutation({
    mutationFn: async (content: string) =>
      unwrap(
        await scope.client.POST("/api/v1/pcr-batches/{id}/results-preview/", {
          params: { path: { id: batch.id } },
          body: { content },
        }),
      ),
    onSuccess: (answer) => {
      setPreview(answer);
      setProblem(answer.file_error ? t(`pcr.file.${answer.file_error}` as MessageKey) : undefined);
    },
    onError: (caught) => {
      setProblem(t(pcrErrorKey(caught)));
    },
  });
}

export type CsvResults = ReturnType<typeof useCsvResults>;
