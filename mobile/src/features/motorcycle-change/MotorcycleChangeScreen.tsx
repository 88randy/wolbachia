import { useEffect, useRef } from "react";
import { useT } from "../../i18n/I18nProvider.tsx";
import { AppHeader } from "../../ui/AppHeader.tsx";
import { InfoNotice } from "../../ui/InfoNotice.tsx";
import { ScreenScaffold } from "../../ui/ScreenScaffold.tsx";
import { Skeleton } from "../../ui/Skeleton.tsx";
import { ChangeSaved } from "./ChangeSaved.tsx";
import { ChecklistStep } from "./ChecklistStep.tsx";
import { IncidentStep } from "./IncidentStep.tsx";
import { MotorcycleStep } from "./MotorcycleStep.tsx";
import { OdometerStep } from "./OdometerStep.tsx";
import { ReasonStep } from "./ReasonStep.tsx";
import { useMotorcycleChange } from "./use-motorcycle-change.ts";
import type { ChangeModel } from "./use-motorcycle-change.ts";

function Steps({ model }: { readonly model: ChangeModel }) {
  switch (model.draft?.step) {
    case "motorcycle":
      return <MotorcycleStep model={model} />;
    case "odometer":
      return <OdometerStep model={model} />;
    case "checklist":
      return <ChecklistStep model={model} />;
    case "incident":
      return <IncidentStep model={model} />;
    default:
      return <ReasonStep model={model} />;
  }
}

/** Opening the screen resumes the stored draft or starts one; saving shows the outcome instead. */
function useAutoBegin(model: ChangeModel): void {
  const requested = useRef(false);
  const { state, hasSaved, begin } = model;
  const isReady = state !== null && state.canChange && state.draft === null && !hasSaved;
  useEffect(() => {
    if (!isReady || requested.current) return;
    requested.current = true;
    void begin();
  }, [isReady, begin]);
}

/** "Cambiar moto": reason, new motorcycle, both odometers, the new motorcycle's check and, on a breakdown, the report. */
export function MotorcycleChangeScreen() {
  const t = useT();
  const model = useMotorcycleChange();
  useAutoBegin(model);
  const { state } = model;
  if (state === null)
    return (
      <ScreenScaffold header={<AppHeader title={t("motoChange.screen.title")} />}>
        <Skeleton />
        <Skeleton isShort />
      </ScreenScaffold>
    );
  if (state.draft !== null) return <Steps model={model} />;
  if (state.change !== null && model.hasSaved) return <ChangeSaved model={model} state={state} />;
  return (
    <ScreenScaffold header={<AppHeader title={t("motoChange.screen.title")} />}>
      {state.canChange ? (
        <Skeleton />
      ) : (
        <InfoNotice tone="warning" message={t("motoChange.error.shift")} />
      )}
    </ScreenScaffold>
  );
}
