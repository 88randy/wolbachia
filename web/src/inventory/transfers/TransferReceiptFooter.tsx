import { TransferReceiptSignature } from "./TransferReceiptSignature";
import { TransferReceiptResult } from "./TransferReceiptResult";
import type { TransferRecordProps } from "./TransferRecord";
import type { useTransferReception } from "./use-transfer-reception";
import type { useReceptionControls } from "./use-reception-controls";
export function TransferReceiptFooter(props: {
  record: TransferRecordProps;
  model: ReturnType<typeof useTransferReception>;
  controls: ReturnType<typeof useReceptionControls>;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-3 border-t border-line pt-4">
      <TransferReceiptSignature
        scope={props.record.scope}
        model={props.model}
        isBlocked={props.controls.isLocked}
        canSubmit={props.controls.canReceive}
        reason={props.controls.missingStep}
      />
      <TransferReceiptResult model={props.model} transferId={props.record.transfer.id} />
    </div>
  );
}
