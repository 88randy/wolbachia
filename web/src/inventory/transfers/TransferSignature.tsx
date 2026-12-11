import { useEffect, useEffectEvent } from "react";
import { useTranslation } from "react-i18next";
import { SignaturePad } from "../../ui/SignaturePad";
import { useTransferUpload } from "./use-transfer-upload";
import type { TransferUploadScope } from "./use-transfer-upload";

function SignatureFailed({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-critical-fg">
      <span>{t("ui.signaturePad.failed")}</span>
      <button type="button" className="font-semibold underline" onClick={onRetry}>
        {t("allocation.command.retry")}
      </button>
    </div>
  );
}

/** Uploads on its own as soon as a new drawing is selected. */
function useSignatureUpload(scope: TransferUploadScope, onVerified: (id: string) => void) {
  const upload = useTransferUpload(scope, onVerified);
  const { proof, status } = upload;
  const verify = useEffectEvent(() => {
    upload.verify();
  });
  useEffect(() => {
    if (proof && !proof.verifiedAt && status === "idle") verify();
  }, [proof, status]);
  return upload;
}

/**
 * A drawn signature, uploaded and verified through the same private upload flow as any evidence,
 * without a "verify" step for the person: when the drawing is long enough it is saved by itself.
 */
export function TransferSignature(props: {
  scope: TransferUploadScope;
  /** Whose signature it is, e.g. "Walter Rosado Lara". */
  signerName: string;
  isBlocked?: boolean;
  /** Needed when several pads share one page. */
  id?: string;
  onVerified: (id: string) => void;
}) {
  const { t } = useTranslation();
  const upload = useSignatureUpload(props.scope, props.onVerified);
  const canSign = props.scope.identity.permissions?.includes("field.upload") === true;
  if (!canSign) return <p className="m-0 text-sm">{t("ui.signaturePad.noPermission")}</p>;
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <SignaturePad
        id={props.id ?? "signature-pad"}
        label={t("ui.signaturePad.signer", { name: props.signerName })}
        disabled={props.isBlocked === true || upload.isBusy}
        isReady={Boolean(upload.proof?.verifiedAt)}
        onChange={(png) => {
          upload.select(png ? new File([png], "signature.png", { type: "image/png" }) : undefined);
        }}
      />
      {upload.status === "failed" && <SignatureFailed onRetry={upload.verify} />}
    </div>
  );
}
