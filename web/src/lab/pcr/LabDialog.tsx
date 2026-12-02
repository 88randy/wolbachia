import type { ReactNode } from "react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { FieldGrid } from "../../components/kit/FieldGrid";
import { TextField } from "../../forms/TextField";
import { Button } from "../../ui/Button";
import { Dialog } from "../../ui/Dialog";
import { DialogFooter } from "../../ui/DialogFooter";
import type { ExternalLab } from "./pcr-api";
import { useLabForm } from "./use-lab-form";

interface LabDialogProps {
  trigger: ReactNode;
  lab?: ExternalLab | undefined;
  onSaved?: (lab: ExternalLab) => void;
  /** Controlled open state (opened from a row menu); uncontrolled when omitted. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

/** Create or edit one external laboratory (name, contact, address). */
export function LabDialog({ trigger, lab, onSaved, ...control }: LabDialogProps) {
  const { t } = useTranslation();
  const [ownOpen, setOwnOpen] = useState(false);
  const open = control.open ?? ownOpen;
  const setOpen = control.onOpenChange ?? setOwnOpen;
  return (
    <Dialog
      trigger={trigger}
      title={t(lab ? "pcr.labs.edit" : "pcr.labs.new")}
      description={t("pcr.labs.formDescription")}
      open={open}
      onOpenChange={setOpen}
    >
      {open && (
        <LabForm
          lab={lab}
          onDone={(saved) => {
            setOpen(false);
            onSaved?.(saved);
          }}
          onCancel={() => {
            setOpen(false);
          }}
        />
      )}
    </Dialog>
  );
}

interface LabFormProps {
  lab: ExternalLab | undefined;
  onDone: (lab: ExternalLab) => void;
  onCancel: () => void;
}

type LabFormModel = ReturnType<typeof useLabForm>;
type LabKey = "name" | "contact" | "address";

const MAX_LENGTH: Record<LabKey, number> = { name: 200, contact: 200, address: 500 };

function LabField({ form, field }: { form: LabFormModel; field: LabKey }) {
  const { t } = useTranslation();
  const isName = field === "name";
  return (
    <TextField
      id={`pcr-lab-${field}`}
      label={t(`pcr.labs.${field}`)}
      value={form.values[field]}
      maxLength={MAX_LENGTH[field]}
      required={isName}
      error={isName ? form.error : undefined}
      onChange={(event) => {
        form.set(field, event.currentTarget.value);
      }}
    />
  );
}

function LabFields({ form }: { form: LabFormModel }) {
  return (
    <FieldGrid>
      <div className="col-span-full">
        <LabField form={form} field="name" />
      </div>
      <LabField form={form} field="contact" />
      <LabField form={form} field="address" />
    </FieldGrid>
  );
}

function LabForm({ lab, onDone, onCancel }: LabFormProps) {
  const { t } = useTranslation();
  const form = useLabForm(lab, onDone);
  return (
    <form className="flex flex-col gap-5" onSubmit={form.submit}>
      <LabFields form={form} />
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onCancel}>
          {t("common.actions.cancel")}
        </Button>
        <Button type="submit" loading={form.isPending}>
          {t("common.actions.save")}
        </Button>
      </DialogFooter>
    </form>
  );
}
