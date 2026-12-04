import { useTranslation } from "react-i18next";
import { useBlobUrl } from "../../lab/use-blob-url";
import { Button } from "../../ui/Button";
import type { useTransferUpload } from "./use-transfer-upload";

type Upload = ReturnType<typeof useTransferUpload>;

/** The photo state and the action that unbinds it from the line. */
function EvidenceActions({ upload, verified }: { upload: Upload; verified: boolean }) {
  const { t } = useTranslation();
  return (
    <div className="flex min-w-0 flex-col items-start gap-2">
      <p className="m-0 text-sm text-ink-2">
        {t(verified ? "transferEvidence.upload.verified" : "transferEvidence.upload.pending")}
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
  );
}

/** The chosen photo with its state and a way to remove it. */
function EvidenceProof({ upload }: { upload: Upload }) {
  const { t } = useTranslation();
  const { proof, isInvalid } = upload;
  const preview = useBlobUrl(proof && !isInvalid ? proof.file : undefined);
  if (!proof) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      {preview && (
        <img
          src={preview}
          alt={t("transferEvidence.upload.preview", { name: proof.file.name })}
          className="size-20 rounded-md border border-line object-cover"
        />
      )}
      <EvidenceActions upload={upload} verified={Boolean(proof.verifiedAt)} />
    </div>
  );
}

/** What the person needs to see: the photo itself, its state, and a way to try again. */
export function TransferEvidenceFeedback({ upload }: { upload: Upload }) {
  const { t } = useTranslation();
  const { proof, isInvalid, status } = upload;
  return (
    <div aria-live="polite" className="flex min-w-0 flex-col gap-2">
      {!proof && <p className="m-0 text-caption text-ink-2">{t("transferEvidence.upload.hint")}</p>}
      <EvidenceProof upload={upload} />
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
