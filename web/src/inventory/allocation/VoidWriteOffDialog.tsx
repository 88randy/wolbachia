import { VoidDialog, useVoidLimits } from "../../void";
import type { AllocationScope, WriteOff } from "./allocation-query";
import { useWriteOffVoid } from "./use-write-off-void";
interface Props {
  scope: AllocationScope;
  row: WriteOff;
  label: string;
  onClose: () => void;
}
const SUPPLY_NOTE_MIN_LENGTH = 10;
/** Append an immutable event with a required note for every catalog reason. */
export function VoidWriteOffDialog(props: Props) {
  const configured = useVoidLimits();
  const limits = {
    ...configured,
    minLength: Math.max(SUPPLY_NOTE_MIN_LENGTH, configured.minLength),
  };
  const submit = useWriteOffVoid(props.scope, props.row);
  return (
    <VoidDialog
      record={props.label}
      reasonPolicy="required-note"
      limits={limits}
      submit={submit}
      onVoided={props.onClose}
      onCancel={props.onClose}
    />
  );
}
