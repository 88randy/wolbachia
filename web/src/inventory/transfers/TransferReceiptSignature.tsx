import { useId } from "react";
import { useTranslation } from "react-i18next";
import type { MessageKey } from "@wolbachia/i18n";
import { Cluster } from "../../components/kit/Cluster";
import { useMe } from "../../session/use-me";
import { displayNameOf } from "../../shell/user-display";
import { Button } from "../../ui/Button";
import { TransferSignature } from "./TransferSignature";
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
  const reasonId = useId();
  return (
    <>
      <TransferSignature
        scope={scope}
        signerName={displayNameOf(me.user)}
        isBlocked={isBlocked}
        onVerified={model.verifySignature}
      />
      <Cluster justify="end">
        {reason && !canSubmit && (
          <p id={reasonId} className="m-0 mr-auto text-[13px] text-ink-2">
            {t(reason)}
          </p>
        )}
        <Button
          loading={model.write.isBusy}
          aria-disabled={!canSubmit || undefined}
          aria-describedby={reason && !canSubmit ? reasonId : undefined}
          onClick={() => {
            if (canSubmit) model.send();
          }}
        >
          {t("transfers.action.receive")}
        </Button>
      </Cluster>
    </>
  );
}
