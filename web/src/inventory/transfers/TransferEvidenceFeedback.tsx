import { useTranslation } from "react-i18next";
import { useBlobUrl } from "../../lab/use-blob-url";
import { Button } from "../../ui/Button";
import type { useTransferUpload } from "./use-transfer-upload";

/** What the person needs to see: the photo itself, its state, and a way to try again. */
export function TransferEvidenceFeedback({
  upload,
}: {
  upload: ReturnType<typeof useTransferUpload>;
}) {
  const { t } = useTranslation();
  const { proof, isInvalid, status } = upload;
  const preview = useBlobUrl(proof && !isInvalid ? proof.file : undefined);
  return (
    <div aria-live="polite" className="flex min-w-0 flex-col gap-2">
      {!proof && <p className="m-0 text-caption text-ink-2">{t("transferEvidence.upload.hint")}</p>}
      {proof && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {preview && (
            <img
              src={preview}
              alt={t("transferEvidence.upload.preview", { name: proof.file.name })}
              className="size-20 rounded-md border border-line object-cover"
            />
          )}
          <div className="flex min-w-0 flex-col items-start gap-2">
            <p className="m-0 text-sm text-ink-2">
              {t(
                proof.verifiedAt
                  ? "transferEvidence.upload.verified"
                  : "transferEvidence.upload.pending",
              )}
            </p>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                upload.select(undefined);
              }}
            >
              {t("transferEvidence.upload.remove")}
            </Button>
          </div>
        </div>
      )}
      {isInvalid && <p role="alert">{t("transferEvidence.upload.invalid")}</p>}
      {status === "failed" && (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-critical-fg">
          <span>{t("transferEvidence.upload.failed")}</span>
          <Button type="button" variant="secondary" size="sm" onClick={upload.verify}>
            {t("common.actions.retry")}
          </Button>
        </div>
      )}
    </div>
  );
}
