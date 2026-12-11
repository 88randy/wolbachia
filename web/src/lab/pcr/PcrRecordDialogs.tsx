import { ReasonDialog } from "./ReasonDialog";
import { ReceiveDialog } from "./ReceiveDialog";
import { ShipDialog } from "./ShipDialog";
import type { PcrDetail } from "./pcr-api";
import type { PcrDialog } from "./PcrRecordActions";

interface PcrRecordDialogsProps {
  batch: PcrDetail;
  dialog: PcrDialog;
  onDialog: (dialog: PcrDialog) => void;
}

/** The dialogs a PCR record opens: ship, receive, and every reason-required correction. */
export function PcrRecordDialogs({ batch, dialog, onDialog }: PcrRecordDialogsProps) {
  const control = (kind: "ship" | "receive") => ({
    open: dialog === kind,
    onOpenChange: (open: boolean) => {
      onDialog(open ? kind : null);
    },
  });
  return (
    <>
      <ShipDialog batch={batch} {...control("ship")} />
      <ReceiveDialog batch={batch} {...control("receive")} />
      {dialog !== null && dialog !== "ship" && dialog !== "receive" && (
        <ReasonDialog
          batch={batch}
          mode={dialog}
          open
          onOpenChange={(open) => {
            if (!open) onDialog(null);
          }}
        />
      )}
    </>
  );
}
