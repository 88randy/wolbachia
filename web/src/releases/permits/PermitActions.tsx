import { useState } from "react";
import { useTranslation } from "react-i18next";
import { PermitActionButton } from "./PermitActionButton";
import { PermitActionDialogs } from "./PermitActionDialogs";
import type { OpenAction } from "./PermitActionDialogs";
import type { Permit } from "./permits-query";

/**
 * Actions of W45, "Suspender ahora" last (primary). No permission: hidden. Allowed but blocked by
 * state (already suspended, releases blocked): focusable with the reason in a tooltip. A
 * suspension is never edited or undone here.
 */
export function PermitActions({ permit }: { permit: Permit }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<OpenAction>();
  const suspended = permit.suspension ? t("permits.suspend.blockedAlready") : null;
  const planBlocked = permit.blocked_by.length > 0 ? t("releases.plan.blocked") : null;
  return (
    <>
      <PermitActionButton action="version" blockedReason={suspended} onOpen={setOpen} />
      <PermitActionButton action="plan" blockedReason={planBlocked} onOpen={setOpen} />
      <PermitActionButton action="suspend" blockedReason={suspended} onOpen={setOpen} />
      <PermitActionDialogs
        open={open}
        permit={permit}
        onClose={() => {
          setOpen(undefined);
        }}
      />
    </>
  );
}
