import { useState } from "react";
import { useTranslation } from "react-i18next";
import { dateToInstant } from "./pcr-instant";
import type { PcrCommand } from "./pcr-commands";
import type { usePcrUpload } from "./use-pcr-command";
import { usePcrDate } from "./use-pcr-date";

type Files = ReturnType<typeof usePcrUpload>;

/** Field values of the shipping form. */
function useShipFields() {
  const day = usePcrDate();
  const [carrier, setCarrier] = useState("");
  const [tracking, setTracking] = useState("");
  const [file, setFile] = useState<File>();
  const [fileError, setFileError] = useState<string>();
  const pickFile = (next: File | undefined, problem: string | undefined) => {
    setFile(next);
    setFileError(problem);
  };
  return {
    day,
    carrier,
    setCarrier,
    tracking,
    setTracking,
    file,
    fileError,
    setFileError,
    pickFile,
  };
}

/** The receipt's verified id, null without a file, undefined when the upload failed. */
async function receiptOf(files: Files, file: File | undefined) {
  if (!file) return null;
  try {
    return await files.upload(file);
  } catch {
    return undefined;
  }
}

/** Field state of the shipping form and the submit that uploads the receipt first. */
export function useShipForm(run: (command: PcrCommand) => void, files: Files) {
  const { t } = useTranslation();
  const fields = useShipFields();
  const submit = async () => {
    if (!fields.tracking.trim()) return;
    const evidence = await receiptOf(files, fields.file);
    if (evidence === undefined) {
      fields.setFileError(t("pcr.error.pcr_file_not_ready"));
      return;
    }
    run({
      kind: "ship",
      occurred_at: dateToInstant(fields.day.date, fields.day.timeZone),
      tracking_number: fields.tracking.trim(),
      carrier: fields.carrier.trim(),
      evidence_id: evidence,
    });
  };
  return { fields, submit };
}
