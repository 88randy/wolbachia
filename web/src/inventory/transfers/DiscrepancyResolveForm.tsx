import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Section } from "../../components/kit/Section";
import { ValidatedTextField } from "../../forms/ValidatedTextField";
import { DiscrepancyOutcomeFields } from "./DiscrepancyOutcomeFields";
import { DiscrepancySubmit } from "./DiscrepancySubmit";
import type { DiscrepancyRecordState } from "./discrepancy-use-record";
import styles from "./transfers.module.css";

function ReasonField({ state }: { state: DiscrepancyRecordState }) {
  const { t } = useTranslation();
  const id = useId();
  const hint = t("discrepancies.close.reasonHint", { min: state.limits.minLength });
  return (
    <ValidatedTextField
      id={id}
      label={t("discrepancies.close.reason")}
      value={state.draft.reason}
      maxLength={state.limits.maxLength}
      hint={hint}
      validate={(value) => (value.trim().length < state.limits.minLength ? hint : undefined)}
      onChange={(event) => {
        state.setReason(event.currentTarget.value);
      }}
    />
  );
}

/** Close an open transfer discrepancy: one outcome per line and a reason (minimum per backend). */
export function DiscrepancyResolveForm({ state }: { state: DiscrepancyRecordState }) {
  const { t } = useTranslation();
  return (
    <Section title={t("discrepancies.close.title")}>
      <div className="flex flex-col gap-4">
        <fieldset
          disabled={state.command.isFrozen || !state.isFresh || !state.isOnline}
          className={styles.proof}
        >
          {state.record?.lines.map((line) => (
            <DiscrepancyOutcomeFields key={line.id} state={state} line={line} />
          ))}
          <ReasonField state={state} />
        </fieldset>
        <DiscrepancySubmit state={state} />
      </div>
    </Section>
  );
}
