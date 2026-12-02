import { useTranslation } from "react-i18next";
import type { MessageKey } from "@wolbachia/i18n";
import { can } from "../../session/can";
import { useMe } from "../../session/use-me";
import { Button } from "../../ui/Button";
import { PERMIT_MANAGE, PERMIT_SUSPEND, SCHEDULE_MANAGE } from "./permissions";
import type { OpenAction } from "./PermitActionDialogs";

type Action = NonNullable<OpenAction>;

const ACTIONS: Record<
  Action,
  { permissions: readonly string[]; label: MessageKey; variant: "primary" | "secondary" }
> = {
  version: {
    permissions: [PERMIT_MANAGE],
    label: "permits.detail.newVersion",
    variant: "secondary",
  },
  suspend: { permissions: [PERMIT_SUSPEND], label: "permits.suspend.action", variant: "primary" },
  // The backend needs both codes on the permit pair to plan a release.
  plan: {
    permissions: [PERMIT_MANAGE, SCHEDULE_MANAGE],
    label: "releases.plan.action",
    variant: "secondary",
  },
};

interface Props {
  action: Action;
  /** Allowed but blocked by state: disabled and described by the element with this id. */
  blockedBy: string | undefined;
  onOpen: (action: Action) => void;
}

/** No permission: not rendered. Blocked by state: disabled and tied to its visible reason. */
export function PermitActionButton({ action, blockedBy, onOpen }: Props) {
  const { t } = useTranslation();
  const spec = ACTIONS[action];
  const me = useMe();
  if (!spec.permissions.every((permission) => can(me, permission))) return null;
  return (
    <Button
      variant={spec.variant}
      disabled={blockedBy !== undefined}
      aria-describedby={blockedBy}
      onClick={() => {
        onOpen(action);
      }}
    >
      {t(spec.label)}
    </Button>
  );
}
