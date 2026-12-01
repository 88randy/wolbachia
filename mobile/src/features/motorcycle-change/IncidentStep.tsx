import { useEffect, useRef } from "react";
import { useT } from "../../i18n/I18nProvider.tsx";
import { IncidentFeedback } from "../incidents/IncidentFeedback.tsx";
import { IncidentForm } from "../incidents/IncidentForm.tsx";
import { useM12 } from "../incidents/use-m-12.ts";
import { StepQuestion } from "../field-ui/StepQuestion.tsx";
import { InfoNotice } from "../../ui/InfoNotice.tsx";
import { ChangeFrame } from "./ChangeFrame.tsx";
import { IncidentSaveButton } from "./IncidentSaveButton.tsx";
import { ReportChoice } from "./ReportChoice.tsx";
import { isOlderReport } from "./report-ready.ts";
import type { ChangeModel } from "./use-motorcycle-change.ts";

/** Starts the breakdown report draft once, when the courier is reporting and none exists for this shift. */
function useBeginReport(isReporting: boolean, m12: ReturnType<typeof useM12>) {
  const requested = useRef(false);
  const canBegin = m12.state?.canBegin === true;
  const hasReport = m12.state?.draft?.kind === "report";
  const { service, recover } = m12;
  useEffect(() => {
    if (!isReporting) requested.current = false;
    if (!isReporting || !canBegin || hasReport || requested.current) return;
    requested.current = true;
    void recover(() => service.begin("report"));
  }, [isReporting, canBegin, hasReport, recover, service]);
}

/**
 * Step 5, breakdown only: the existing `incident.report` form (type, description, photos). It is
 * saved in the same local transaction as the change but travels and is answered as its own event.
 */
export function IncidentStep({ model }: { readonly model: ChangeModel }) {
  const t = useT();
  const m12 = useM12();
  const isReporting = model.draft?.reportIncident === true;
  useBeginReport(isReporting, m12);
  const isOlder = isOlderReport(m12.state, model.draft?.startedAt);
  return (
    <ChangeFrame
      model={model}
      step="incident"
      footer={<IncidentSaveButton model={model} m12={m12} />}
    >
      <StepQuestion
        title={t("motoChange.incident.question")}
        hint={t("motoChange.incident.hint")}
      />
      <ReportChoice model={model} />
      {isReporting && isOlder ? (
        <InfoNotice tone="warning" message={t("motoChange.incident.older")} />
      ) : null}
      {isReporting && !isOlder ? (
        <>
          <IncidentFeedback model={m12} />
          <IncidentForm model={m12} />
        </>
      ) : null}
    </ChangeFrame>
  );
}
