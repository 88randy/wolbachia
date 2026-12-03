import type { Schemas } from "@wolbachia/api-client";
import type { SubmitEvent } from "react";
import { useTranslation } from "react-i18next";
import { FormFooter } from "../../components/kit/FormFooter";
import { FormLayout } from "../../components/kit/FormLayout";
import { FormSection } from "../../components/kit/FormSection";
import { timeZoneLongName } from "../../format/time-zone";
import { Button } from "../../ui/Button";
import { InlineNotice } from "../../ui/InlineNotice";
import { ConditionCaptureFields } from "./ConditionCaptureFields";
import type { useConditionCapture } from "./use-condition-capture";
interface Props {
  capture: ReturnType<typeof useConditionCapture>;
  status: Schemas["ConditionStatus"];
  ready: boolean;
  online: boolean;
}
/** The footer's status line: the result of the last save, or why the button waits. */
function CaptureStatus({ capture, ready }: Pick<Props, "capture" | "ready">) {
  const { t } = useTranslation();
  const message = capture.state.message ?? (ready ? null : "conditions.state.verifying");
  return <span role="status">{message ? t(message) : ""}</span>;
}
/** Sticky save footer: the status line, then "Registrar lectura" with its progress. */
function CaptureFooter(props: Pick<Props, "capture" | "ready"> & { disabled: boolean }) {
  const { t } = useTranslation();
  return (
    <FormFooter status={<CaptureStatus capture={props.capture} ready={props.ready} />}>
      <Button type="submit" disabled={props.disabled} loading={props.capture.state.busy}>
        {t("conditions.action.capture")}
      </Button>
    </FormFooter>
  );
}
/** W18 capture on the form template: one section, the sticky footer with the save action. */
export function ConditionCaptureForm({ capture, status, ready, online }: Props) {
  const { t, i18n } = useTranslation();
  const disabled = !online || !ready || capture.state.busy || capture.state.uncertain;
  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!disabled) void capture.submit(status);
  }
  const footer = <CaptureFooter capture={capture} ready={ready} disabled={disabled} />;
  const notices = !online && (
    <InlineNotice tone="warning">{t("conditions.state.offline")}</InlineNotice>
  );
  return (
    <FormLayout
      label={t("conditions.action.capture")}
      onSubmit={submit}
      notices={notices}
      footer={footer}
    >
      <FormSection
        title={t("conditions.section.observation")}
        description={`${timeZoneLongName(status.timezone, i18n.language)} · ${t("conditions.field.timeHint")}`}
      >
        <ConditionCaptureFields capture={capture} timeZone={status.timezone} />
      </FormSection>
    </FormLayout>
  );
}
