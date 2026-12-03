import { useTranslation } from "react-i18next";
import { FormSection } from "../../../components/kit/FormSection";
import { TextField } from "../../../forms/TextField";
import { InlineNotice } from "../../../ui/InlineNotice";
import { blockersOf, errorKeyOf, reasonKeyOf } from "./centers-api";
import type { CloseReason } from "./use-close-reason";

function Refusal({ error }: { error: unknown }) {
  const { t } = useTranslation();
  const blockers = blockersOf(error);
  if (blockers.length === 0)
    return <InlineNotice tone="critical">{t(errorKeyOf(error))}</InlineNotice>;
  return (
    <InlineNotice tone="critical">
      <p>{t("centersAdmin.close.blocked")}</p>
      <ul className="m-0 pl-4">
        {blockers.map((row) => (
          <li key={row.reason}>{t(reasonKeyOf(row.reason), row.params ?? {})}</li>
        ))}
      </ul>
    </InlineNotice>
  );
}

/** The last step: the reason (required), enabled only when every blocking row is ready. */
export function DeactivateStep({ step }: { step: CloseReason }) {
  const { t } = useTranslation();
  return (
    <FormSection
      title={t("centersAdmin.close.final")}
      description={t("centersAdmin.close.finalHint")}
    >
      <div className="flex flex-col gap-4">
        <TextField
          id="center-close-reason"
          label={t("centersAdmin.close.reason")}
          hint={t("centersAdmin.close.reasonHint")}
          value={step.reason}
          maxLength={500}
          required
          disabled={!step.isReady}
          onChange={(event) => {
            step.setReason(event.currentTarget.value);
          }}
        />
        {step.deactivate.isError && <Refusal error={step.deactivate.error} />}
      </div>
    </FormSection>
  );
}
