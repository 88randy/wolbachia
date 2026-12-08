import { FilePen } from "lucide-react";
import type { ComponentProps } from "react";
import { useTranslation } from "react-i18next";
import { Textarea } from "@/components/ui/textarea";
import { FormSection } from "../../components/kit/FormSection";
import { SheetForm } from "../../components/kit/SheetForm";
import { Button } from "../../ui/Button";
import { Tooltip } from "../../ui/Tooltip";
import { REVISION_REASON_MAX, useExportRevise } from "./use-export-revise";

type ReviseButtonProps = ComponentProps<typeof Button> & { isBlocked?: boolean };

// Radix `asChild` passes its handlers and ref as props: spread them onto the button.
function ReviseButton({ isBlocked, ...rest }: ReviseButtonProps) {
  const { t } = useTranslation();
  const button = (
    <Button
      {...rest}
      variant="secondary"
      aria-disabled={isBlocked || undefined}
      leadingIcon={<FilePen aria-hidden="true" />}
    >
      {t("regulatory.exportJob.reviseAction")}
    </Button>
  );
  return isBlocked ? (
    <Tooltip content={t("regulatory.exportJob.reviseBlockedState")}>{button}</Tooltip>
  ) : (
    button
  );
}

function ReasonField({ form }: { form: ReturnType<typeof useExportRevise> }) {
  const { t } = useTranslation();
  return (
    <FormSection title={t("regulatory.exportJob.reviseReason")}>
      <Textarea
        aria-label={t("regulatory.exportJob.reviseReason")}
        value={form.reason}
        maxLength={REVISION_REASON_MAX}
        rows={4}
        required
        onChange={(event) => {
          form.setReason(event.currentTarget.value);
        }}
      />
    </FormSection>
  );
}

function ReviseForm({ jobId }: { jobId: string }) {
  const { t } = useTranslation();
  const form = useExportRevise(jobId);
  return (
    <SheetForm
      trigger={<ReviseButton />}
      title={t("regulatory.exportJob.reviseTitle")}
      description={t("regulatory.exportJob.reviseHint")}
      submitLabel={t("regulatory.exportJob.reviseSubmit")}
      canSubmit={form.canSubmit}
      blockedReason={t("regulatory.exportJob.reviseReasonRequired")}
      isBusy={form.isBusy}
      failure={form.failure && t(form.failure)}
      isDirty={form.reason !== ""}
      onReset={form.reset}
      onSubmit={form.submit}
    >
      <ReasonField form={form} />
    </SheetForm>
  );
}

/**
 * "Revisar": a required reason, then a new file from the same request (the original stays). Only
 * a ready or expired file can be revised; otherwise the button says why it is blocked.
 */
export function ExportReviseSheet({ jobId, isRevisable }: { jobId: string; isRevisable: boolean }) {
  return isRevisable ? <ReviseForm jobId={jobId} /> : <ReviseButton isBlocked />;
}
