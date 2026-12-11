import { useTranslation } from "react-i18next";
import { TextField } from "../../forms/TextField";
import { DateField } from "../../ui/DateField";
import { FilePicker } from "./FilePicker";
import { PcrDialogShell } from "./PcrDialogShell";
import type { ControlledProps } from "./pcr-dialog-types";
import { usePcrCommand, usePcrUpload } from "./use-pcr-command";
import { useShipForm } from "./use-ship-form";

const EVIDENCE_TYPES = ["application/pdf", "image/jpeg", "image/png"];

type Fields = ReturnType<typeof useShipForm>["fields"];

function DateAndTracking({ fields }: { fields: Fields }) {
  const { t } = useTranslation();
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <DateField
        id="pcr-ship-date"
        label={t("pcr.ship.date")}
        value={fields.day.date}
        max={fields.day.today}
        onChange={fields.day.setDate}
      />
      <TextField
        id="pcr-ship-tracking"
        label={t("pcr.ship.tracking")}
        value={fields.tracking}
        maxLength={100}
        required
        onChange={(event) => {
          fields.setTracking(event.currentTarget.value);
        }}
      />
    </div>
  );
}

function ShipFields({ fields }: { fields: Fields }) {
  const { t } = useTranslation();
  return (
    <>
      <DateAndTracking fields={fields} />
      <TextField
        id="pcr-ship-carrier"
        label={t("pcr.ship.carrier")}
        value={fields.carrier}
        maxLength={200}
        onChange={(event) => {
          fields.setCarrier(event.currentTarget.value);
        }}
      />
      <FilePicker
        id="pcr-ship-evidence"
        label={t("pcr.ship.evidence")}
        accept={EVIDENCE_TYPES}
        typeError={t("pcr.file.type")}
        file={fields.file}
        error={fields.fileError}
        onChange={fields.pickFile}
      />
    </>
  );
}

/** "Registrar envío": date, carrier, tracking number and an optional receipt (photo or PDF). */
export function ShipDialog({ batch, open, onOpenChange }: ControlledProps) {
  const { t } = useTranslation();
  const command = usePcrCommand(batch, () => {
    onOpenChange(false);
  });
  const files = usePcrUpload();
  const form = useShipForm(command.run, files);
  return (
    <PcrDialogShell
      title={t("pcr.ship.title")}
      description={t("pcr.ship.description")}
      open={open}
      onOpenChange={onOpenChange}
      onSubmit={() => void form.submit()}
      error={command.error}
      submit={{ label: t("pcr.ship.submit"), loading: command.isPending || files.isBusy }}
    >
      <ShipFields fields={form.fields} />
    </PcrDialogShell>
  );
}
