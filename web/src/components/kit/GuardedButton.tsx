import { Button } from "../../ui/Button";
import type { ButtonProps } from "../../ui/Button";
import { Tooltip } from "../../ui/Tooltip";

interface GuardedButtonProps extends ButtonProps {
  /** Why the action is blocked and who can unblock it; `null` or absent when allowed. */
  blockedReason?: string | null;
}

/**
 * A button that, when blocked by state or scope, stays focusable (`aria-disabled`), refuses the
 * click and explains why in a tooltip and its accessible description.
 */
export function GuardedButton({ blockedReason, ...props }: GuardedButtonProps) {
  // One tree whether blocked or not: swapping it remounts the button and drops focus (a dialog
  // opened from it could not return focus after a refresh).
  return (
    <Tooltip content={blockedReason}>
      <Button
        {...props}
        {...(blockedReason ? { "aria-disabled": true, "aria-description": blockedReason } : {})}
      />
    </Tooltip>
  );
}
