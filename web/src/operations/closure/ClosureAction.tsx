import { useTranslation } from "react-i18next";
import { GuardedButton } from "../../components/kit/GuardedButton";
import { ConfirmDialog } from "../../ui/ConfirmDialog";
import { Button } from "../../ui/Button";
import { InlineNotice } from "../../ui/InlineNotice";
import { useClosureAction } from "./use-closure-action";
import type { ClosureActionProps, ClosureActionState } from "./use-closure-action";

/** Blocked by pending blockers or offline: the button says why; otherwise it opens the confirmation. */
function CloseTrigger({ action, isBusy }: { action: ClosureActionState; isBusy: boolean }) {
  const { t } = useTranslation();
  if (action.blockedReason)
    return (
      <GuardedButton blockedReason={t(action.blockedReason)}>
        {t("closure.actions.close")}
      </GuardedButton>
    );
  return (
    <ConfirmDialog
      title={t("closure.confirm.title")}
      consequence={t("closure.confirm.consequence")}
      actionLabel={t("closure.actions.confirm")}
      onConfirm={action.confirm}
      trigger={
        <Button aria-disabled={!action.canClose} loading={isBusy} onClick={action.freeze}>
          {t("closure.actions.close")}
        </Button>
      }
    />
  );
}

export function ClosureAction(props: ClosureActionProps) {
  const { t } = useTranslation();
  const action = useClosureAction(props);
  return (
    <>
      {action.hasChanged && (
        <div role="alert">
          <InlineNotice tone="warning">{t("closure.write.changed")}</InlineNotice>
        </div>
      )}
      <CloseTrigger action={action} isBusy={props.write.isBusy} />
    </>
  );
}
