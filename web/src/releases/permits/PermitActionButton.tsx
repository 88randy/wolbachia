import { useTranslation } from "react-i18next";
import type { MessageKey } from "@wolbachia/i18n";
import { can } from "../../session/can";
import { useMe } from "../../session/use-me";
import { GuardedButton } from "../../components/kit/GuardedButton";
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
  /** Allowed but blocked by state: why, and who can unblock it (tooltip); `null` when allowed. */
  blockedReason: string | null;
  onOpen: (action: Action) => void;
}

/** No permission: not rendered. Blocked by state: focusable, refuses the click, says why. */
export function PermitActionButton({ action, blockedReason, onOpen }: Props) {
  const { t } = useTranslation();
  const spec = ACTIONS[action];
  const me = useMe();
  if (!spec.permissions.every((permission) => can(me, permission))) return null;
  return (
    <GuardedButton
      variant={spec.variant}
      blockedReason={blockedReason}
      onClick={() => {
        onOpen(action);
      }}
    >
      {t(spec.label)}
    </GuardedButton>
  );
}
