import { useTranslation } from "react-i18next";
import type { MessageKey } from "@wolbachia/i18n";
import { useMe } from "../../session/use-me";
import { displayNameOf } from "../../shell/user-display";
import { TransferSignature } from "./TransferSignature";
import { TransferSubmitRow } from "./TransferSubmitRow";
import type { TransferScope } from "./transfer-query";
import type { useTransferReception } from "./use-transfer-reception";

interface SignatureProps {
  scope: TransferScope;
  model: ReturnType<typeof useTransferReception>;
  isBlocked: boolean;
  canSubmit: boolean;
  /** What is still missing, as a message key; null when nothing is. */
  reason: MessageKey | null;
}

/** The person who receives signs on the pad, then confirms the reception. */
export function TransferReceiptSignature({
  scope,
  model,
  isBlocked,
  canSubmit,
  reason,
}: SignatureProps) {
  const { t } = useTranslation();
  const me = useMe();
  return (
    <>
      <TransferSignature
        scope={scope}
        signerName={displayNameOf(me.user)}
        isBlocked={isBlocked}
        onVerified={model.verifySignature}
      />
      <TransferSubmitRow
        reason={reason && t(reason)}
        canSubmit={canSubmit}
        isBusy={model.write.isBusy}
        label={t("transfers.action.receive")}
        onSubmit={model.send}
      />
    </>
  );
}
