/* eslint-disable max-lines-per-function -- build phase (2026-12-01): split in the hardening pass. */
import { useId } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useApiClient } from "../../../api/ApiClientProvider";
import { FormAlert } from "../../../forms/FormAlert";
import { Select } from "../../../forms/Select";
import { TextField } from "../../../forms/TextField";
import { useSessionIdentity } from "../../../session/use-session-identity";
import { Button } from "../../../ui/Button";
import { DialogFooter } from "../../../ui/DialogFooter";
import { PermitFormActions } from "../../permits/PermitFormActions";
import { PermitModal } from "../../permits/PermitModal";
import styles from "../../permits/permits.module.css";
import { MAX_BULK } from "./bulk-codes";
import { bulkLotsOptions } from "./bulk-query";
import { BulkPreview } from "./BulkPreview";
import { useBulkDevices } from "./use-bulk-devices";

/** W47 "Register from a lot": one lot, a code prefix and a quantity; every code is previewed. */
export function BulkDevicesDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const ids = [useId(), useId(), useId(), useId(), useId()] as const;
  const form = useBulkDevices();
  const lots = useQuery(bulkLotsOptions(useApiClient(), useSessionIdentity()));
  const options = lots.data ?? [];
  const required = (isMissing: boolean) =>
    form.incomplete && isMissing ? t("releases.bulk.required") : undefined;
  const failure =
    form.failure === undefined
      ? undefined
      : form.failure === "releases.bulk.taken"
        ? t(form.failure, { codes: form.taken })
        : t(form.failure);
  return (
    <PermitModal
      title={t("releases.bulk.title")}
      description={t("releases.bulk.description")}
      isBusy={form.isBusy}
      onClose={onClose}
    >
      {form.created.length > 0 ? (
        <div role="status" className={styles.form}>
          <p className={styles.note}>{t("releases.bulk.done", { count: form.created.length })}</p>
          <ul>
            {form.created.map((device) => (
              <li key={device.id}>
                <Link to="/releases/devices" search={{ search: device.code }}>
                  {device.code}
                </Link>
              </li>
            ))}
          </ul>
          <DialogFooter>
            <Button variant="primary" onClick={onClose}>
              {t("releases.plan.close")}
            </Button>
          </DialogFooter>
        </div>
      ) : (
        <form className={styles.form} onSubmit={form.send} noValidate>
          <Select
            id={ids[0]}
            label={t("releases.bulk.lot")}
            value={form.lotId}
            required
            disabled={form.isBusy}
            error={required(form.lotId === "")}
            hint={lots.isSuccess && options.length === 0 ? t("releases.bulk.lotEmpty") : undefined}
            options={[
              { value: "", label: t("releases.bulk.lotPlaceholder") },
              ...options.map((lot) => ({ value: lot.id, label: lot.code })),
            ]}
            onChange={(event) => {
              const lot = options.find((row) => row.id === event.currentTarget.value);
              form.setLot(event.currentTarget.value, lot?.quadrant ?? "");
            }}
          />
          <TextField
            id={ids[1]}
            label={t("releases.bulk.quadrant")}
            value={form.quadrantId}
            readOnly
          />
          <TextField
            id={ids[2]}
            label={t("releases.bulk.prefix")}
            value={form.prefix}
            maxLength={40}
            required
            disabled={form.isBusy}
            error={required(form.prefix.trim() === "")}
            onChange={(event) => {
              form.setPrefix(event.currentTarget.value);
            }}
          />
          <TextField
            id={ids[3]}
            type="number"
            min={0}
            label={t("releases.bulk.start")}
            value={form.start}
            disabled={form.isBusy}
            onChange={(event) => {
              form.setStart(event.currentTarget.value);
            }}
          />
          <TextField
            id={ids[4]}
            type="number"
            min={1}
            max={MAX_BULK}
            label={t("releases.bulk.quantity")}
            hint={t("releases.bulk.hint")}
            value={form.quantity}
            required
            disabled={form.isBusy}
            error={form.tooMany ? t("releases.bulk.hint") : required(form.codes.length === 0)}
            onChange={(event) => {
              form.setQuantity(event.currentTarget.value);
            }}
          />
          <BulkPreview codes={form.codes} />
          {failure !== undefined && (
            <FormAlert id={`${ids[0]}-failure`} title={t("releases.bulk.failed")} text={failure} />
          )}
          <PermitFormActions
            isBusy={form.isBusy}
            onClose={onClose}
            labels={{ submit: "releases.bulk.submit", busy: "releases.bulk.busy" }}
          />
        </form>
      )}
    </PermitModal>
  );
}
