import { useId } from "react";
import { useTranslation } from "react-i18next";
import { TextField } from "../../forms/TextField";
import { Button } from "../../ui/Button";
import { SignaturePad } from "../../ui/SignaturePad";
import { CommandFeedback } from "./CommandFeedback";
import type { AllocationScope, Reconciliation } from "./allocation-query";
import { useReturnAccept } from "./use-return-accept";
import type { PendingReturn } from "./use-return-accept";

type State = ReturnType<typeof useReturnAccept>;

interface ReturnAcceptFormProps {
  scope: AllocationScope;
  reconciliation: Reconciliation;
  item: PendingReturn;
  courierName: string;
  onClose: () => void;
}

function Fields({ state, item, courierName }: { state: State; item: PendingReturn; courierName: string }) {
  const { t } = useTranslation();
  const id = useId();
  return (
    <>
      <TextField
        id={`${id}-quantity`}
        label={t("allocation.return.quantity")}
        hint={t("allocation.return.quantityHint", { remaining: item.remaining })}
        inputMode="decimal"
        value={state.quantity}
        onChange={(event) => {
          state.setQuantity(event.target.value);
        }}
      />
      <SignaturePad
        id={`${id}-signature`}
        label={t("ui.signaturePad.signer", { name: courierName })}
        disabled={state.command.isBusy}
        onChange={state.setSignature}
      />
    </>
  );
}

function Actions({ state, onClose }: { state: State; onClose: () => void }) {
  const { t } = useTranslation();
  const blockedId = useId();
  return (
    <>
      {state.blocker && (
        <p id={blockedId} className="m-0 text-label text-ink-2">
          {t(state.blocker)}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="tertiary" onClick={onClose}>
          {t("allocation.command.close")}
        </Button>
        <Button
          type="submit"
          loading={state.command.isBusy}
          aria-disabled={state.blocker !== null || undefined}
          aria-describedby={state.blocker ? blockedId : undefined}
        >
          {t("allocation.return.submit")}
        </Button>
      </div>
    </>
  );
}

/** Quantity received back and the courier's handover signature; the server revalidates both. */
export function ReturnAcceptForm(props: ReturnAcceptFormProps) {
  const { t } = useTranslation();
  const state = useReturnAccept(props.scope, props.reconciliation, props.item);
  return (
    <form
      className="flex flex-col gap-3"
      aria-label={t("allocation.return.formTitle")}
      onSubmit={(event) => {
        event.preventDefault();
        state.submit();
      }}
    >
      <Fields state={state} item={props.item} courierName={props.courierName} />
      <Actions state={state} onClose={props.onClose} />
      <CommandFeedback command={state.command} successKey="allocation.return.accepted" />
    </form>
  );
}
