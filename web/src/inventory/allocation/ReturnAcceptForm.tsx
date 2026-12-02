import { useId } from "react";
import { useTranslation } from "react-i18next";
import { TextField } from "../../forms/TextField";
import { SignaturePad } from "../../ui/SignaturePad";
import { BlockedSubmit } from "./BlockedSubmit";
import { CommandFeedback } from "./CommandFeedback";
import type { AllocationScope, Reconciliation } from "./allocation-query";
import { useReturnAccept } from "./use-return-accept";
import type { PendingReturn } from "./use-return-accept";

interface ReturnAcceptFormProps {
  scope: AllocationScope;
  reconciliation: Reconciliation;
  item: PendingReturn;
  courierName: string;
  onClose: () => void;
}
type State = ReturnType<typeof useReturnAccept>;

function Fields({ state, form }: { state: State; form: ReturnAcceptFormProps }) {
  const { t } = useTranslation();
  const id = useId();
  return (
    <>
      <TextField
        id={`${id}-quantity`}
        label={t("allocation.return.quantity")}
        hint={t("allocation.return.quantityHint", { remaining: form.item.remaining })}
        inputMode="decimal"
        value={state.quantity}
        onChange={(event) => {
          state.setQuantity(event.target.value);
        }}
      />
      <SignaturePad
        id={`${id}-signature`}
        label={t("ui.signaturePad.signer", { name: form.courierName })}
        disabled={state.command.isBusy}
        onChange={state.setSignature}
      />
    </>
  );
}

/** Quantity received back and the courier's handover signature; the server revalidates both. */
export function ReturnAcceptForm(props: ReturnAcceptFormProps) {
  const { t } = useTranslation();
  const state = useReturnAccept(props.scope, props);
  return (
    <form
      className="flex flex-col gap-3"
      aria-label={t("allocation.return.formTitle")}
      onSubmit={(event) => {
        event.preventDefault();
        state.submit();
      }}
    >
      <Fields state={state} form={props} />
      <BlockedSubmit
        blocker={state.blocker}
        isBusy={state.command.isBusy}
        label={t("allocation.return.submit")}
        onClose={props.onClose}
      />
      <CommandFeedback command={state.command} successKey="allocation.return.accepted" />
    </form>
  );
}
