import { useEffect, useId } from "react";
import { useTranslation } from "react-i18next";
import { FileChooser } from "../../forms/FileChooser";
import { useTransferUpload } from "./use-transfer-upload";
import type { TransferUploadScope } from "./use-transfer-upload";
import { TransferEvidenceFeedback } from "./TransferEvidenceFeedback";
import styles from "./transfers.module.css";

interface EvidenceProps {
  scope: TransferUploadScope;
  label: string;
  onVerified: (id: string) => void;
  isBlocked?: boolean;
}

type Upload = ReturnType<typeof useTransferUpload>;

/** The app's file chooser: a translated button and the chosen name, never the browser's own text. */
function EvidenceChooser({ label, upload }: { label: string; upload: Upload }) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-xs font-bold text-ink">
        {label}
      </label>
      <FileChooser
        id={id}
        accept="image/jpeg,image/png"
        file={upload.proof?.file}
        disabled={undefined}
        invalid={upload.isInvalid}
        describedBy={undefined}
        onChange={(event) => {
          upload.select(event.target.files?.[0]);
          // Clearing the native value lets the same file be chosen again after removing it.
          event.target.value = "";
        }}
      />
    </div>
  );
}

/** A photo: it is saved as soon as it is chosen, with no extra "verify" step. */
export function TransferEvidence({ scope, label, onVerified, isBlocked = false }: EvidenceProps) {
  const { t } = useTranslation();
  const upload = useTransferUpload(scope, onVerified);
  const { proof, status, isInvalid } = upload;
  useEffect(() => {
    if (proof && !proof.verifiedAt && status === "idle" && !isInvalid) upload.verify();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- start once per chosen photo
  }, [proof, status, isInvalid]);
  if (!scope.identity.permissions?.includes("field.upload"))
    return <p>{t("transferEvidence.upload.noPermission")}</p>;
  return (
    <fieldset className={styles.proof} disabled={isBlocked || upload.isBusy}>
      <EvidenceChooser label={label} upload={upload} />
      <TransferEvidenceFeedback upload={upload} />
    </fieldset>
  );
}
