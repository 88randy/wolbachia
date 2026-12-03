import type { ReactNode } from "react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { FormFooter } from "../../../components/kit/FormFooter";
import { FormLayout } from "../../../components/kit/FormLayout";
import { FormSection } from "../../../components/kit/FormSection";
import { FormSheet, useFormSheetClose, useFormSheetDirty } from "../../../components/kit/FormSheet";
import { useChangedFrom } from "../../../forms/use-changed-from";
import { Button } from "../../../ui/Button";
import type { CenterRow } from "./centers-api";
import { CenterFormFields } from "./CenterFormFields";
import { useCenterForm } from "./use-center-form";

interface CenterFormDialogProps {
  /** Omitted when a row menu opens it (controlled `open`). */
  trigger?: ReactNode;
  center?: CenterRow | undefined;
  /** Controlled open state (opened from a row menu); uncontrolled when omitted. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

/** "Nuevo centro" or "Editar centro" in the list's side panel. */
export function CenterFormDialog({ trigger, center, ...control }: CenterFormDialogProps) {
  const { t } = useTranslation();
  const [ownOpen, setOwnOpen] = useState(false);
  const open = control.open ?? ownOpen;
  const setOpen = control.onOpenChange ?? setOwnOpen;
  return (
    <FormSheet
      trigger={trigger}
      title={t(center ? "centersAdmin.form.editTitle" : "centersAdmin.form.title")}
      description={t("centersAdmin.form.timezoneNote")}
      open={open}
      onOpenChange={setOpen}
    >
      {open && (
        <CenterForm
          center={center}
          onClose={() => {
            setOpen(false);
          }}
        />
      )}
    </FormSheet>
  );
}

function CenterFooter(props: { isEdit: boolean; isPending: boolean; onCancel: () => void }) {
  const { t } = useTranslation();
  return (
    <FormFooter>
      <Button variant="secondary" onClick={props.onCancel}>
        {t("common.actions.cancel")}
      </Button>
      <Button type="submit" loading={props.isPending}>
        {t(props.isEdit ? "centersAdmin.form.save" : "centersAdmin.form.create")}
      </Button>
    </FormFooter>
  );
}

function CenterForm({ center, onClose }: { center: CenterRow | undefined; onClose: () => void }) {
  const { t } = useTranslation();
  const form = useCenterForm(center, onClose);
  useFormSheetDirty(useChangedFrom({ name: form.name, code: form.code }));
  const close = useFormSheetClose(onClose);
  const title = t(center ? "centersAdmin.form.editTitle" : "centersAdmin.form.title");
  return (
    <FormLayout
      label={title}
      surface="plain"
      onSubmit={(event) => {
        event.preventDefault();
        form.submit();
      }}
      footer={
        <CenterFooter isEdit={center !== undefined} isPending={form.isPending} onCancel={close} />
      }
    >
      <FormSection title={title}>
        <CenterFormFields form={form} isEdit={center !== undefined} />
      </FormSection>
    </FormLayout>
  );
}
