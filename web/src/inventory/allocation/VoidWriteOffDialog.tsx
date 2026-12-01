import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { VoidDialog, useVoidLimits } from "../../void";
import { originOptions } from "./allocation-query";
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
  const consequence = useWriteOffConsequence(props);
  const limits = {
    ...configured,
    minLength: Math.max(SUPPLY_NOTE_MIN_LENGTH, configured.minLength),
  };
  const submit = useWriteOffVoid(props.scope, props.row);
  return (
    <VoidDialog
      record={props.label}
      consequence={consequence}
      reasonPolicy="required-note"
      limits={limits}
      submit={submit}
      onVoided={props.onClose}
      onCancel={props.onClose}
    />
  );
}

function useWriteOffConsequence({ scope, row }: Props) {
  const { t } = useTranslation();
  const options = originOptions(scope, scope.pathname);
  const locations = useQuery({ ...options, enabled: options.enabled && row.kind === "lot" }).data;
  if (row.kind === "bag") return t("voiding.writeOff.bagConsequence");
  const location = locations?.find((location) => location.id === row.location_id);
  return t("voiding.writeOff.lotConsequence", { location: location?.name || row.location_id });
}
