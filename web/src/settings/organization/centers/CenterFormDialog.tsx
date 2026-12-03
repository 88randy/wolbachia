import type { ReactNode } from "react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { FormFooter } from "../../../components/kit/FormFooter";
import { FormLayout } from "../../../components/kit/FormLayout";
import { FormSection } from "../../../components/kit/FormSection";
import { FormSheet } from "../../../components/kit/FormSheet";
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

function CenterForm({ center, onClose }: { center: CenterRow | undefined; onClose: () => void }) {
  const { t } = useTranslation();
  const form = useCenterForm(center, onClose);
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
        <FormFooter>
          <Button variant="secondary" onClick={onClose}>
            {t("common.actions.cancel")}
          </Button>
          <Button type="submit" loading={form.isPending}>
            {t(center ? "centersAdmin.form.save" : "centersAdmin.form.create")}
          </Button>
        </FormFooter>
      }
    >
      <FormSection title={title}>
        <CenterFormFields form={form} isEdit={center !== undefined} />
      </FormSection>
    </FormLayout>
  );
}
