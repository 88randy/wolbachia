import { useTranslation } from "react-i18next";
import { Dialog } from "../ui/Dialog";
import { Button } from "../ui/Button";
import { Tooltip } from "../ui/Tooltip";
import { decisionBlockReason } from "./shift-validation";
import { useShiftDialog } from "./use-shift-dialog";
import type { ShiftDialogOptions } from "./use-shift-dialog";
import { ShiftDecisionForm } from "./ShiftDecisionForm";
export function ShiftDecisionDialog({ shift, kind, isReady, readSequence }: ShiftDialogOptions) {
  const { t } = useTranslation();
  const dialog = useShiftDialog({ shift, kind, isReady, readSequence });
  const reason = decisionBlockReason(shift, kind, isReady);
  const label = t(kind === "approve" ? "shift.action.approve" : "shift.action.observe");
  return (
    <Dialog
      open={dialog.isOpen}
      onOpenChange={dialog.onOpenChange}
      title={label}
      description={t(kind === "approve" ? "shift.action.approveHint" : "shift.action.observeHint")}
      trigger={
        <DecisionButton kind={kind} label={label} reason={reason === null ? null : t(reason)} />
      }
    >
      <ShiftDecisionForm
        form={dialog.form}
        label={label}
        onSubmit={dialog.onSubmit}
        onCancel={dialog.onCancel}
      />
    </Dialog>
  );
}

interface DecisionButtonProps {
  kind: ShiftDialogOptions["kind"];
  label: string;
  reason: string | null;
}

/** The decision trigger; when blocked it stays focusable and explains why in a tooltip. */
function DecisionButton({ kind, label, reason, ...trigger }: DecisionButtonProps) {
  const button = (
    <Button
      {...trigger}
      variant={kind === "approve" ? "primary" : "secondary"}
      aria-disabled={reason !== null}
      aria-description={reason ?? undefined}
    >
      {label}
    </Button>
  );
  return reason === null ? button : <Tooltip content={reason}>{button}</Tooltip>;
}
