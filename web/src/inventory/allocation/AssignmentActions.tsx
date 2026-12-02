import { Link } from "@tanstack/react-router";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { FormFooter } from "../../components/kit/FormFooter";
import { useCan } from "../../session/use-can";
import { buttonVariants } from "../../ui/button-variants";
import { Button } from "../../ui/Button";
import { CancelDeliveryDialog } from "./CancelDeliveryDialog";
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

/** Only what the delivery's state allows: edit and hand out, void, or go match the day. */
export function AssignmentActions({
  panel,
  courierName,
}: {
  panel: AssignmentPanelState;
  courierName: string;
}) {
  const { t } = useTranslation();
  const canReconcile = useCan()("inventory.reconcile");
  const id = useId();
  const { command, draft, saved, status } = panel;
  if (status === "received")
    return (
      <FormFooter>
        {canReconcile && (
          <Link to="/inventory/reconciliations" className={buttonVariants({ variant: "primary" })}>
            {t("allocation.delivery.goReconcile")}
          </Link>
        )}
      </FormFooter>
    );
  if (status === "released")
    return (
      <FormFooter>
        <CancelAction panel={panel} label={courierName} />
      </FormFooter>
    );
  const isBlocked = draft.blockers.length > 0 || panel.revision.hasConflict;
  const isPhoneOnly = panel.mode === "phone";
  const needsSignature = !isPhoneOnly && !panel.signatureBlob;
  const reason = panel.revision.hasConflict
    ? t("allocation.revision.chooseFirst")
    : isBlocked
      ? t(draft.blockers[0] ?? "allocation.assignment.blockerLines")
      : saved && needsSignature
        ? t("allocation.assignment.needsSignature")
        : "";
  return (
    <FormFooter status={reason && <span id={id}>{reason}</span>}>
      <Button
        variant={saved ? "secondary" : "primary"}
        loading={command.isBusy}
        aria-disabled={isBlocked || undefined}
        aria-describedby={isBlocked ? id : undefined}
        onClick={panel.create}
      >
        {t(saved ? "allocation.delivery.saveChanges" : "allocation.assignment.create")}
      </Button>
      {saved && panel.mode === "either" && (
        <Button
          variant="secondary"
          loading={command.isBusy}
          aria-disabled={isBlocked || undefined}
          onClick={() => {
            if (!isBlocked) panel.release(false);
          }}
        >
          {t("allocation.delivery.saveUnsigned")}
        </Button>
      )}
      {saved && (
        <Button
          loading={command.isBusy}
          aria-disabled={isBlocked || needsSignature || undefined}
          aria-describedby={reason ? id : undefined}
          onClick={() => {
            if (!isBlocked && !needsSignature) panel.release(!isPhoneOnly);
          }}
        >
          {t(isPhoneOnly ? "allocation.delivery.handOverPhone" : "allocation.assignment.release")}
        </Button>
      )}
    </FormFooter>
  );
}
