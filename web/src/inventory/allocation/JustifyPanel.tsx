import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Section } from "../../components/kit/Section";
import { Button } from "../../ui/Button";
import { CommandFeedback } from "./CommandFeedback";
import { ReasonFields } from "./ReasonFields";
import { useJustify } from "./use-justify";
import type { AllocationScope } from "./allocation-query";
import type { ReconciliationRow } from "./reconciliation-equation";

function Actions({
  state,
  blockedId,
  onClose,
}: {
  state: ReturnType<typeof useJustify>;
  blockedId: string | undefined;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <Button variant="tertiary" onClick={onClose}>
        {t("allocation.command.close")}
      </Button>
      <Button
        type="submit"
        loading={state.command.isBusy}
        aria-disabled={state.blocker !== null || undefined}
        aria-describedby={blockedId}
      >
        {t("allocation.reconciliation.justifySubmit")}
      </Button>
    </div>
  );
}

export function JustifyPanel(props: {
  scope: AllocationScope;
  row: ReconciliationRow;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const blockedId = useId();
  const state = useJustify(props.scope, props.row);
  const blocked = state.blocker === null ? undefined : blockedId;
  return (
    <Section title={t("allocation.reconciliation.justifyTitle")}>
      <form
        className="flex flex-col gap-3"
        aria-label={t("allocation.reconciliation.justifyTitle")}
        onSubmit={(event) => {
          event.preventDefault();
          state.submit();
        }}
      >
        <ReasonFields fields={state.reason} />
        {state.blocker !== null && (
          <p id={blockedId} className="m-0 text-label text-ink-2">
            {t(state.blocker)}
          </p>
        )}
        <Actions state={state} blockedId={blocked} onClose={props.onClose} />
        <CommandFeedback command={state.command} successKey="allocation.reconciliation.justified" />
      </form>
    </Section>
  );
}
