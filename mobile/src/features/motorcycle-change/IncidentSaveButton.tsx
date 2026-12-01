import { useT } from "../../i18n/I18nProvider.tsx";
import type { useM12 } from "../incidents/use-m-12.ts";
import { SaveButton } from "./SaveButton.tsx";
import { isReportComplete } from "./report-ready.ts";
import type { ChangeModel } from "./use-motorcycle-change.ts";

/** Save for a breakdown: waits for the report when the courier is sending one. */
export function IncidentSaveButton({
  model,
  m12,
}: {
  readonly model: ChangeModel;
  readonly m12: ReturnType<typeof useM12>;
}) {
  const t = useT();
  const isReporting = model.draft?.reportIncident === true;
  const reportId = isReporting ? m12.state?.draft?.eventId : undefined;
  const isWaiting = isReporting && !isReportComplete(m12.state);
  return (
    <SaveButton
      model={model}
      extraReason={isWaiting ? t("motoChange.incident.incomplete") : undefined}
      onSave={() => {
        // `run` writes the form's buffered text first; `model.save` reports its own failure.
        void m12.run(async () => {
          await model.save(reportId);
        });
      }}
    />
  );
}
