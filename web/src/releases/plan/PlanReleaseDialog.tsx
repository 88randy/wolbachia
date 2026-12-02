/* eslint-disable max-lines-per-function, complexity -- build phase (2026-12-01): split in the hardening pass. */
import { useId } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useApiClient } from "../../api/ApiClientProvider";
import { FormAlert } from "../../forms/FormAlert";
import { Select } from "../../forms/Select";
import { TextField } from "../../forms/TextField";
import { useSessionIdentity } from "../../session/use-session-identity";
import { Button } from "../../ui/Button";
import { DialogFooter } from "../../ui/DialogFooter";
import { PermitFormActions } from "../permits/PermitFormActions";
import { PermitModal } from "../permits/PermitModal";
import type { Permit } from "../permits/permits-query";
import styles from "../permits/permits.module.css";
import { planChoicesOptions } from "./plan-query";
import { PlannedSummary } from "./PlannedSummary";
import { usePlanRelease } from "./use-plan-release";

interface Props {
  permit: Permit;
  onClose: () => void;
}

/** W45 "Plan release": a release point inside the permit zone, a courier and a day. */
export function PlanReleaseDialog({ permit, onClose }: Props) {
  const { t } = useTranslation();
  const ids = [useId(), useId(), useId()] as const;
  const form = usePlanRelease(permit);
  const choices = useQuery(
    planChoicesOptions(useApiClient(), useSessionIdentity(), {
      quadrant: permit.quadrant,
      center: permit.center,
      geometry: permit.current_version?.geometry,
    }),
  );
  const points = choices.data?.points ?? [];
  const missing = (value: string) =>
    form.incomplete && value === "" ? t("releases.plan.required") : undefined;
  return (
    <PermitModal
      title={t("releases.plan.title", { code: permit.code })}
      description={t("releases.plan.description")}
      isBusy={form.isBusy}
      onClose={onClose}
    >
      {form.planned ? (
        <>
          <PlannedSummary
            planned={form.planned}
            points={points}
            couriers={choices.data?.couriers ?? []}
          />
          <DialogFooter>
            <Button variant="primary" onClick={onClose}>
              {t("releases.plan.close")}
            </Button>
          </DialogFooter>
        </>
      ) : (
        <form className={styles.form} onSubmit={form.send} noValidate>
          <Select
            id={ids[0]}
            label={t("releases.plan.point")}
            value={form.pointId}
            required
            disabled={form.isBusy}
            error={missing(form.pointId)}
            hint={
              choices.isSuccess && points.length === 0 ? t("releases.plan.pointEmpty") : undefined
            }
            options={[
              { value: "", label: t("releases.plan.pointPlaceholder") },
              ...points.map((point) => ({ value: point.id, label: point.code })),
            ]}
            onChange={(event) => {
              form.setPointId(event.currentTarget.value);
            }}
          />
          <Select
            id={ids[1]}
            label={t("releases.plan.courier")}
            value={form.courierId}
            required
            disabled={form.isBusy}
            error={missing(form.courierId)}
            options={[
              { value: "", label: t("releases.plan.courierPlaceholder") },
              ...(choices.data?.couriers ?? []).map((person) => ({
                value: person.id,
                label: person.display_name,
              })),
            ]}
            onChange={(event) => {
              form.setCourierId(event.currentTarget.value);
            }}
          />
          <TextField
            id={ids[2]}
            type="date"
            label={t("releases.plan.date")}
            value={form.dueDate}
            required
            disabled={form.isBusy}
            error={missing(form.dueDate)}
            onChange={(event) => {
              form.setDueDate(event.currentTarget.value);
            }}
          />
          {form.failure !== undefined && (
            <FormAlert
              id={`${ids[0]}-failure`}
              title={t("releases.plan.failed")}
              text={t(form.failure)}
            />
          )}
          <PermitFormActions
            isBusy={form.isBusy}
            onClose={onClose}
            labels={{ submit: "releases.plan.submit", busy: "releases.plan.busy" }}
          />
        </form>
      )}
    </PermitModal>
  );
}
