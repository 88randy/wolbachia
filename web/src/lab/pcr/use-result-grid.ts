import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { PcrDetail, PcrOutcome, PcrResultRow, PcrSample, PcrTarget } from "./pcr-api";

type Serotype = PcrResultRow["serotype"];
const CT_PATTERN = /^\d{1,2}(\.\d{1,2})?$/;

export interface ResultDraft {
  outcome: string;
  serotype: string;
  ct: string;
}

/** One grid line: a sample and one of the batch's targets. */
export interface GridLine {
  key: string;
  sample: PcrSample;
  target: PcrTarget;
  /** The current result; a non-invalid one is locked (repeat only after "invalid"). */
  existing: PcrDetail["results"][number] | undefined;
}

function linesOf(batch: PcrDetail): GridLine[] {
  const current = new Map(
    batch.results
      .filter((row) => row.current)
      .map((row) => [`${row.sample_id}:${row.target}`, row]),
  );
  return batch.samples.flatMap((sample) =>
    batch.targets.map((target) => {
      const key = `${sample.id}:${target}`;
      return { key, sample, target, existing: current.get(key) };
    }),
  );
}

function rowsOf(drafts: Record<string, ResultDraft>): PcrResultRow[] {
  return Object.entries(drafts)
    .filter(([, draft]) => draft.outcome)
    .map(([key, draft]) => {
      const [sampleId = "", target = "dengue"] = key.split(":");
      const keepsSerotype = target === "dengue" && draft.outcome === "positive";
      return {
        sample_id: sampleId,
        target: target as PcrTarget,
        outcome: draft.outcome as PcrOutcome,
        serotype: (keepsSerotype ? draft.serotype : "") as Serotype,
        ct_value: draft.ct.trim() ? draft.ct.trim().replace(",", ".") : null,
      };
    });
}

/** The manual grid: drafts per line, checked (something chosen, Ct format) before saving. */
export function useResultGrid(batch: PcrDetail) {
  const { t } = useTranslation();
  const [drafts, setDrafts] = useState<Record<string, ResultDraft>>({});
  const [problem, setProblem] = useState<string>();
  const rows = rowsOf(drafts);
  const badCt = rows.some(
    (row) => typeof row.ct_value === "string" && !CT_PATTERN.test(row.ct_value),
  );
  return {
    lines: linesOf(batch),
    drafts,
    problem,
    update: (key: string, patch: Partial<ResultDraft>) => {
      setDrafts((previous) => ({
        ...previous,
        [key]: { outcome: "", serotype: "", ct: "", ...previous[key], ...patch },
      }));
    },
    /** The rows to save, or `undefined` after showing why nothing can be saved yet. */
    check: (): PcrResultRow[] | undefined => {
      const reason =
        rows.length === 0
          ? t("pcr.results.nothing")
          : badCt
            ? t("pcr.row.pcr_ct_invalid", { min: 0, max: 60 })
            : undefined;
      setProblem(reason);
      return reason ? undefined : rows;
    },
  };
}

export type ResultGrid = ReturnType<typeof useResultGrid>;
