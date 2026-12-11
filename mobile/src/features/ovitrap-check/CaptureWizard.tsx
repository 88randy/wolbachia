import { DiagnosticLine } from "../diagnostics/DiagnosticLine.tsx";
import { displayPointCode } from "../day/point-code.ts";
import { useT } from "../../i18n/I18nProvider.tsx";
import { AppHeader } from "../../ui/AppHeader.tsx";
import { cameraFixAction } from "../../system-settings/camera-fix.ts";
import { InfoNotice } from "../../ui/InfoNotice.tsx";
import { ScreenScaffold } from "../../ui/ScreenScaffold.tsx";
import { DiscardCaptureBanner } from "./DiscardCaptureBanner.tsx";
import { CaptureFooter } from "./CaptureFooter.tsx";
import { CaptureNotices } from "./CaptureNotices.tsx";
import { CapturePageBody } from "./CapturePageBody.tsx";
import { RepeatBlock } from "./RepeatBlock.tsx";
import type { CaptureProps } from "./model.ts";
import { useCaptureFlow } from "./use-capture-flow.ts";
import { useCatalogRecovery } from "./use-catalog-recovery.ts";
import { CatalogMissing } from "./CatalogMissing.tsx";

function WizardHeader({
  draft,
  flow,
}: {
  readonly draft: CaptureProps["draft"];
  readonly flow: ReturnType<typeof useCaptureFlow>;
}) {
  const t = useT();
  return (
    <AppHeader
      title={t(draft.mode === "place" ? "field.capture.titlePlace" : "field.capture.titleCheck")}
      subtitle={
        draft.point ? t("field.day.point", { code: displayPointCode(draft.point.code) }) : undefined
      }
      step={{ current: flow.number, total: flow.total }}
      onBack={flow.isFirst ? undefined : flow.back}
    />
  );
}

function WizardError({ errorKey }: { readonly errorKey: CaptureProps["model"]["errorKey"] }) {
  const t = useT();
  if (!errorKey) return null;
  return <InfoNotice tone="danger" message={t(errorKey)} action={cameraFixAction(errorKey, t)} />;
}

/** One capture (place or check) as pages: "Paso X de N", one question, one button at the bottom. */
export function CaptureWizard(props: CaptureProps) {
  const { model, draft } = props;
  const flow = useCaptureFlow(props);
  const isCatalogMissing = useCatalogRecovery(props);
  if (isCatalogMissing) return <CatalogMissing {...props} />;
  return (
    <ScreenScaffold
      scrollResetKey={flow.page}
      header={<WizardHeader draft={draft} flow={flow} />}
      footer={<CaptureFooter {...props} flow={flow} />}
    >
      <WizardError errorKey={model.errorKey} />
      <DiagnosticLine errorKey={model.errorKey} />
      <DiscardCaptureBanner {...props} />
      <CaptureNotices {...props} />
      {flow.isFirst && !draft.replacesEventId ? <RepeatBlock {...props} /> : null}
      <CapturePageBody page={flow.page} {...props} />
    </ScreenScaffold>
  );
}
