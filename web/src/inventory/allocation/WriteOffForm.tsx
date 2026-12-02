import { useId } from "react";
import { useTranslation } from "react-i18next";
import { FormFooter } from "../../components/kit/FormFooter";
import { DateField } from "../../ui/DateField";
import { Button } from "../../ui/Button";
import { CommandFeedback } from "./CommandFeedback";
import { ReasonFields } from "./ReasonFields";
import { RpbiEvidence } from "./RpbiEvidence";
import { WriteOffTargetFields } from "./WriteOffTargetFields";
import type { WriteOffForm as Form } from "./use-write-off-form";
import type { AllocationScope } from "./allocation-query";

/** Sticky footer: what blocks the submit (or nothing) on the left, Close and Register right. */
function Footer({ form, onClose }: { form: Form; onClose: () => void }) {
  const { t } = useTranslation();
  const blocker = form.blockers[0];
  const id = useId();
  return (
    <FormFooter status={blocker && <span id={id}>{t(blocker)}</span>}>
      <Button variant="tertiary" onClick={onClose}>
        {t("allocation.command.close")}
      </Button>
      <Button
        type="submit"
        loading={form.command.isBusy}
        aria-disabled={blocker !== undefined || undefined}
        aria-describedby={blocker ? id : undefined}
      >
        {t("allocation.writeOff.submit")}
      </Button>
    </FormFooter>
  );
}

function DateInput({ form }: { form: Form }) {
  const { t } = useTranslation();
  return (
    <div className="max-w-60">
      <DateField
        id="write-off-date"
        label={t("allocation.writeOff.fieldDate")}
        value={form.date}
        onChange={form.setDate}
      />
    </div>
  );
}

/**
 * The one write-off form of W17 and W39. A biological Lot or any Bag cannot be submitted until a
 * server-verified RPBI handling receipt exists; the disabled submit names what is missing.
 */
export function WriteOffForm(props: { scope: AllocationScope; form: Form; onClose: () => void }) {
  const { t } = useTranslation();
  const { scope, form } = props;
  return (
    <form
      className="flex flex-1 flex-col"
      aria-label={t("allocation.writeOff.formTitle")}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        form.submit();
      }}
    >
      <div className="flex flex-1 flex-col gap-5 px-6 py-5">
        <WriteOffTargetFields form={form} />
        <ReasonFields fields={form.reason} />
        <DateInput form={form} />
        {form.isBiological && (
          <RpbiEvidence
            scope={scope}
            rpbiUploadId={form.rpbiUploadId}
            onVerified={form.setRpbiUploadId}
          />
        )}
        <CommandFeedback command={form.command} successKey="allocation.writeOff.recorded" />
      </div>
      <Footer form={form} onClose={props.onClose} />
    </form>
  );
}
