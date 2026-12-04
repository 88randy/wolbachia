import { useState } from "react";
import { useOfficialExport } from "./use-official-export";
import type { Dataset, FileFormat } from "./use-official-export";

export const EXPORT_STEPS = 3;

function useExportChoices() {
  const [dataset, setDataset] = useState<Dataset>("releases");
  const [format, setFormat] = useState<FileFormat>("csv");
  const [range, setRange] = useState<{ from?: string; to?: string }>({});
  const [recipient, setRecipient] = useState("");
  return { dataset, setDataset, format, setFormat, range, setRange, recipient, setRecipient };
}

/** W57 in three steps: the data, the period and format, then the recipient and the download. */
export function useExportWizard() {
  const [step, setStep] = useState(1);
  const choices = useExportChoices();
  const { dataset, format, range, recipient } = choices;
  const { status, start, retry } = useOfficialExport();
  const hasDates = range.from !== undefined;
  const download = () => {
    if (range.from === undefined) return;
    const to = range.to ?? range.from;
    void start({ dataset, format, from: range.from, to, recipient: recipient.trim() });
  };
  return {
    ...choices,
    step,
    status,
    retry,
    hasDates,
    back: () => {
      setStep((current) => Math.max(1, current - 1));
    },
    next: () => {
      if (step === 2 && !hasDates) return;
      if (step < EXPORT_STEPS) setStep(step + 1);
      else download();
    },
  };
}

export type ExportWizard = ReturnType<typeof useExportWizard>;
