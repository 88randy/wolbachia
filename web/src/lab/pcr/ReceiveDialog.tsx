import { useTranslation } from "react-i18next";
import { DateField } from "../../ui/DateField";
import { PcrDialogShell } from "./PcrDialogShell";
import type { ControlledProps } from "./pcr-dialog-types";
import { dateToInstant } from "./pcr-instant";
import { usePcrCommand } from "./use-pcr-command";
import { usePcrDate } from "./use-pcr-date";

/** "Marcar recibida": the date the external laboratory got the samples. */
export function ReceiveDialog({ batch, open, onOpenChange }: ControlledProps) {
  const { t } = useTranslation();
  const day = usePcrDate();
  const command = usePcrCommand(batch, () => {
    onOpenChange(false);
  });
  return (
    <PcrDialogShell
      title={t("pcr.receive.title")}
      description={t("pcr.receive.description")}
      open={open}
      onOpenChange={onOpenChange}
      onSubmit={() => {
        command.run({ kind: "receive", occurred_at: dateToInstant(day.date, day.timeZone) });
      }}
      error={command.error}
      submit={{ label: t("pcr.action.receive"), loading: command.isPending }}
    >
      <div className="max-w-60">
        <DateField
          id="pcr-receive-date"
          label={t("pcr.receive.date")}
          value={day.date}
          max={day.today}
          onChange={day.setDate}
        />
      </div>
    </PcrDialogShell>
  );
}
