import { Link } from "@tanstack/react-router";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { FormFooter } from "../../components/kit/FormFooter";
import { useCan } from "../../session/use-can";
import { buttonVariants } from "../../ui/button-variants";
import { Button } from "../../ui/Button";
import { CancelDeliveryDialog } from "./CancelDeliveryDialog";
import type { MessageKey } from "@wolbachia/i18n";
import type { AssignmentPanelState } from "./use-assignment-panel";

function CancelAction({ panel, label }: { panel: AssignmentPanelState; label: string }) {
  const { t } = useTranslation();
  const [isOpen, setOpen] = useState(false);
  if (!panel.saved) return null;
  return (
    <>
      <Button
        variant="secondary"
        onClick={() => {
          setOpen(true);
        }}
      >
        {t("allocation.delivery.cancel")}
      </Button>
      {isOpen && (
        <CancelDeliveryDialog
          assignment={panel.saved}
          label={label}
          onClose={() => {
            setOpen(false);
          }}
        />
      )}
    </>
  );
}

function ReceivedActions() {
  const { t } = useTranslation();
  const canReconcile = useCan()("inventory.reconcile");
  return (
    <FormFooter>
      {canReconcile && (
        <Link to="/inventory/reconciliations" className={buttonVariants({ variant: "primary" })}>
          {t("allocation.delivery.goReconcile")}
        </Link>
      )}
    </FormFooter>
  );
}

function blockReasonKey(panel: AssignmentPanelState, needsSignature: boolean): MessageKey | "" {
  if (panel.revision.hasConflict) return "allocation.revision.chooseFirst";
  if (panel.draft.blockers.length > 0)
    return panel.draft.blockers[0] ?? "allocation.assignment.blockerLines";
  return panel.saved && needsSignature ? "allocation.assignment.needsSignature" : "";
}

function SaveUnsigned(props: { panel: AssignmentPanelState; isBlocked: boolean }) {
  const { t } = useTranslation();
  const { panel, isBlocked } = props;
  return (
    <Button
      variant="secondary"
      loading={panel.command.isBusy}
      aria-disabled={isBlocked || undefined}
      onClick={() => {
        if (!isBlocked) panel.release(false);
      }}
    >
      {t("allocation.delivery.saveUnsigned")}
    </Button>
  );
}

function ReleaseButtons(props: { panel: AssignmentPanelState; id: string; reason: string }) {
  const { t } = useTranslation();
  const { panel, id, reason } = props;
  const isBlocked = panel.draft.blockers.length > 0 || panel.revision.hasConflict;
  const isPhoneOnly = panel.mode === "phone";
  const needsSignature = !isPhoneOnly && !panel.signatureBlob;
  const busy = panel.command.isBusy;
  return (
    <>
      {panel.mode === "either" && <SaveUnsigned panel={panel} isBlocked={isBlocked} />}
      <Button
        loading={busy}
        aria-disabled={isBlocked || needsSignature || undefined}
        aria-describedby={reason ? id : undefined}
        onClick={() => {
          if (!isBlocked && !needsSignature) panel.release(!isPhoneOnly);
        }}
      >
        {t(isPhoneOnly ? "allocation.delivery.handOverPhone" : "allocation.assignment.release")}
      </Button>
    </>
  );
}

function ChangeActions({ panel }: { panel: AssignmentPanelState }) {
  const { t } = useTranslation();
  const id = useId();
  const isBlocked = panel.draft.blockers.length > 0 || panel.revision.hasConflict;
  const needsSignature = panel.mode !== "phone" && !panel.signatureBlob;
  const key = blockReasonKey(panel, needsSignature);
  const reason = key && t(key);
  return (
    <FormFooter status={reason && <span id={id}>{reason}</span>}>
      <Button
        variant={panel.saved ? "secondary" : "primary"}
        loading={panel.command.isBusy}
        aria-disabled={isBlocked || undefined}
        aria-describedby={isBlocked ? id : undefined}
        onClick={panel.create}
      >
        {t(panel.saved ? "allocation.delivery.saveChanges" : "allocation.assignment.create")}
      </Button>
      {panel.saved && <ReleaseButtons panel={panel} id={id} reason={reason} />}
    </FormFooter>
  );
}

/** Only what the delivery's state allows: edit and hand out, void, or go match the day. */
export function AssignmentActions(props: { panel: AssignmentPanelState; courierName: string }) {
  const { panel, courierName } = props;
  if (panel.status === "received") return <ReceivedActions />;
  if (panel.status === "released")
    return (
      <FormFooter>
        <CancelAction panel={panel} label={courierName} />
      </FormFooter>
    );
  return <ChangeActions panel={panel} />;
}
