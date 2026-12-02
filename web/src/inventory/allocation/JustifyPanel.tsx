import { useTranslation } from "react-i18next";
import { Section } from "../../components/kit/Section";
import { BlockedSubmit } from "./BlockedSubmit";
import { CommandFeedback } from "./CommandFeedback";
import { ReasonFields } from "./ReasonFields";
import { useJustify } from "./use-justify";
import type { AllocationScope } from "./allocation-query";
import type { ReconciliationRow } from "./reconciliation-equation";

/** Explain a reconciliation difference with a reason; a conflict keeps what was typed. */
export function JustifyPanel(props: {
  scope: AllocationScope;
  row: ReconciliationRow;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const state = useJustify(props.scope, props.row);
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
        <BlockedSubmit
          blocker={state.blocker}
          isBusy={state.command.isBusy}
          label={t("allocation.reconciliation.justifySubmit")}
          onClose={props.onClose}
        />
        <CommandFeedback command={state.command} successKey="allocation.reconciliation.justified" />
      </form>
    </Section>
  );
}
