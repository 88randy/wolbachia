import { useTranslation } from "react-i18next";
import { useMe } from "../../session/use-me";
import { displayNameOf } from "../../shell/user-display";
import { TransferSignature } from "./TransferSignature";
import { TransferSubmitRow } from "./TransferSubmitRow";
import { TransferWriteFeedback } from "./TransferWriteFeedback";
import { useTransferDispatch } from "./use-transfer-dispatch";
import type { TransferRecordProps } from "./TransferRecord";

/** Send the shipment: the person who hands it over signs on the pad, then sends. */
export function TransferDispatch(props: TransferRecordProps) {
  const { t } = useTranslation();
  const me = useMe();
  const { write, verifySignature, send, canSubmit } = useTransferDispatch(props);
  return (
    <section className="flex min-w-0 flex-col gap-4">
      <TransferSignature
        scope={props.scope}
        signerName={displayNameOf(me.user)}
        isBlocked={write.isBusy || write.isFrozen}
        onVerified={verifySignature}
      />
      <TransferSubmitRow
        reason={canSubmit ? null : t("transfers.write.dispatchNeedsSignature")}
        canSubmit={canSubmit}
        isBusy={write.isBusy}
        label={t("transfers.action.dispatch")}
        onSubmit={send}
      />
      <TransferWriteFeedback write={write} onRetry={send} />
    </section>
  );
}
