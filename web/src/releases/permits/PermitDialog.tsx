import { useId } from "react";
import { useTranslation } from "react-i18next";
import { FormFooter } from "../../components/kit/FormFooter";
import { FormLayout } from "../../components/kit/FormLayout";
import { FormSheet, useFormSheetClose } from "../../components/kit/FormSheet";
import { useChangedFrom } from "../../forms/use-changed-from";
import { FormAlert } from "../../forms/FormAlert";
import { SubmitButton } from "../../forms/SubmitButton";
import { Button } from "../../ui/Button";
import { PermitFormFields } from "./PermitFormFields";
import type { Permit } from "./permits-query";
import { usePermitForm } from "./use-permit-form";

interface Props {
  /** Present when appending a version to an existing permit. */
  permit?: Permit;
  onClose: () => void;
  onSaved: () => void;
}

type Form = ReturnType<typeof usePermitForm>;

/** Cancel, then save; a pending submit refuses to close and keeps the button's width. */
function PermitSheetFooter({
  form,
  isVersion,
  onClose,
}: { form: Form } & Props & { isVersion: boolean }) {
  const { t } = useTranslation();
  const close = useFormSheetClose(onClose);
  return (
    <FormFooter>
      <Button
        variant="secondary"
        aria-disabled={form.isBusy}
        onClick={() => {
          if (!form.isBusy) close();
        }}
      >
        {t("common.actions.cancel")}
      </Button>
      <SubmitButton
        label={t(isVersion ? "permits.form.submitVersion" : "permits.form.submitCreate")}
        busyLabel={t("permits.form.busy")}
        isBusy={form.isBusy}
      />
    </FormFooter>
  );
}

function PermitAlert({ alert }: { alert: NonNullable<Form["alert"]> }) {
  const { t } = useTranslation();
  return <FormAlert id={useId()} title={t("permits.form.failure")} text={t(alert)} />;
}

/**
 * W44 creates a permit; W45 appends a version with the same form, guarded by the revision. A wide
 * side panel (the zone map needs room) with the form template and its sticky footer.
 */
export function PermitDialog(props: Props) {
  const { permit, onClose, onSaved } = props;
  const { t } = useTranslation();
  const form = usePermitForm(permit, onSaved);
  const isDirty = useChangedFrom(form.draft) || form.document.file !== undefined;
  const title = permit
    ? t("permits.form.titleVersion", { code: permit.code })
    : t("permits.form.titleCreate");
  return (
    <FormSheet
      open
      size="wide"
      title={title}
      isDirty={isDirty}
      onOpenChange={(open) => {
        if (!open && !form.isBusy) onClose();
      }}
    >
      <FormLayout
        label={title}
        surface="plain"
        onSubmit={form.send}
        notices={form.alert !== undefined && <PermitAlert alert={form.alert} />}
        footer={<PermitSheetFooter {...props} form={form} isVersion={permit !== undefined} />}
      >
        <PermitFormFields form={form} isVersion={permit !== undefined} />
      </FormLayout>
    </FormSheet>
  );
}
