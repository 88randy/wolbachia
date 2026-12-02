import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { OverflowAction } from "../../components/templates/OverflowMenu";
import { deliveryLink } from "./delivery-columns";
import type { DeliveryRow } from "./delivery-columns";
import { statusOf } from "./use-assignment-panel";

function cancelKey(status: ReturnType<typeof statusOf>) {
  if (status === "released") return "allocation.delivery.cancel" as const;
  if (status === "received") return "allocation.delivery.cancelBlocked" as const;
  return "allocation.delivery.menu.cancelNotYet" as const;
}

function openKey(status: ReturnType<typeof statusOf>) {
  return status === "planned" || status === "cancelled"
    ? ("allocation.delivery.menu.edit" as const)
    : ("allocation.delivery.menu.open" as const);
}

/** A row offers only what its state allows: open/edit, and cancel while it is released. */
export function useDeliveryMenu() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [voiding, setVoiding] = useState<DeliveryRow | null>(null);
  const rowMenu = (row: DeliveryRow): OverflowAction[] => {
    const status = statusOf(row);
    return [
      {
        id: "open",
        label: t(openKey(status)),
        onSelect: () => {
          void navigate(deliveryLink(row));
        },
      },
      {
        id: "cancel",
        label: t(cancelKey(status)),
        destructive: true,
        disabled: status !== "released",
        onSelect: () => {
          setVoiding(row);
        },
      },
    ];
  };
  const close = () => {
    setVoiding(null);
  };
  return { rowMenu, voiding, close };
}
