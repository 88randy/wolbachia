import { useNavigate } from "@tanstack/react-router";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import type { OverflowAction } from "../../components/templates/OverflowMenu";
import { useCan } from "../../session/use-can";
import { useSessionIdentity } from "../../session/use-session-identity";
import type { ReconciliationRow } from "./reconciliation-equation";
import { courierState } from "./use-assignment-route";

interface MenuContext {
  t: TFunction;
  canJustify: boolean;
  can: ReturnType<typeof useCan>;
  navigate: ReturnType<typeof useNavigate>;
  onJustify: (row: ReconciliationRow) => void;
}

function justifyAction({ t, canJustify, onJustify }: MenuContext, row: ReconciliationRow) {
  const hasDifference = row.state === "difference";
  const label = !hasDifference
    ? "allocation.reconciliation.menu.balanced"
    : canJustify
      ? "allocation.reconciliation.justify"
      : "allocation.reconciliation.menu.noPermission";
  return {
    id: "justify",
    label: t(label),
    disabled: !hasDifference || !canJustify,
    onSelect: () => {
      onJustify(row);
    },
  };
}

function deliveryAction({ t, can, navigate }: MenuContext, row: ReconciliationRow) {
  return (
    can("inventory.allocate") && {
      id: "delivery",
      label: t("allocation.reconciliation.menu.seeDelivery"),
      onSelect: () => {
        const assignment = row.reconciliation.assignment;
        void navigate({
          to: "/inventory/assignments/new",
          search: { date: assignment.date },
          state: courierState(assignment.courier_id),
        });
      },
    }
  );
}

function differencesAction({ t, can, canJustify, navigate }: MenuContext, row: ReconciliationRow) {
  const code = row.reconciliation.discrepancy_code;
  return (
    (can("discrepancy.read") || canJustify) && {
      id: "differences",
      label: t(
        code
          ? "allocation.reconciliation.openDiscrepancy"
          : "allocation.reconciliation.noLinkedDiscrepancy",
      ),
      disabled: !code,
      onSelect: () => {
        if (code) void navigate({ to: "/inventory/discrepancies/$code", params: { code } });
      },
    }
  );
}

/** The ⋯ menu of a reconciliation line: justify the difference, see the delivery, open the case. */
export function useReconciliationRowMenu(onJustify: (row: ReconciliationRow) => void) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const can = useCan();
  const identity = useSessionIdentity();
  const canJustify = identity.permissions?.includes("inventory.reconcile") === true;
  const context: MenuContext = { t, canJustify, can, navigate, onJustify };
  return (row: ReconciliationRow): OverflowAction[] =>
    [
      justifyAction(context, row),
      deliveryAction(context, row),
      differencesAction(context, row),
    ].filter((action): action is OverflowAction => action !== false);
}
