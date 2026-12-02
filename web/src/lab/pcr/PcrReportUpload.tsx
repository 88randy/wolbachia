import { FileUp } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../../ui/Button";
import { FilePicker } from "./PcrDialogs";
import type { PcrDetail } from "./pcr-api";
import { usePcrCommand, usePcrUpload } from "./use-pcr-command";

/** The file first, then the step that attaches it; a failed upload keeps the choice. */
function useReportUpload(batch: PcrDetail) {
  const { t } = useTranslation();
  const files = usePcrUpload();
  const command = usePcrCommand(batch);
  const [file, setFile] = useState<File>();
  const [error, setError] = useState<string>();
  return {
    file,
    error: error ?? command.error,
    isBusy: files.isBusy || command.isPending,
    choose: (next: File | undefined, problem: string | undefined) => {
      setFile(next);
      setError(problem);
    },
    upload: () => {
      if (!file) return;
      files.upload(file).then(
        (uploadId) => {
          command.run({ kind: "report", upload_id: uploadId });
          setFile(undefined);
        },
        () => {
          setError(t("pcr.error.pcr_file_not_ready"));
        },
      );
    },
  };
}

/** Upload the laboratory's PDF report. */
export function PcrReportUpload({ batch }: { batch: PcrDetail }) {
  const { t } = useTranslation();
  const report = useReportUpload(batch);
  return (
    <div className="flex flex-wrap items-end gap-3 border-t border-line pt-3">
      <FilePicker
        id="pcr-report"
        label={t("pcr.detail.uploadReport")}
        accept={["application/pdf"]}
        typeError={t("pcr.file.typePdf")}
        file={report.file}
        error={report.error}
        onChange={report.choose}
      />
      <Button
        variant="secondary"
        leadingIcon={<FileUp aria-hidden="true" />}
        aria-disabled={!report.file || undefined}
        loading={report.isBusy}
        onClick={report.upload}
      >
        {t("pcr.detail.uploadReport")}
      </Button>
    </div>
  );
}
