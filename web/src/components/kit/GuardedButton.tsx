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
  if (!blockedReason) return <Button {...props} />;
  return (
    <Tooltip content={blockedReason}>
      <Button {...props} aria-disabled={true} aria-description={blockedReason} />
    </Tooltip>
  );
}
