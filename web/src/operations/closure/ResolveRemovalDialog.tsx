import { useId } from "react";
import { useTranslation } from "react-i18next";
import { ValidatedTextField } from "../../forms/ValidatedTextField";
import { Button } from "../../ui/Button";
import { Dialog } from "../../ui/Dialog";
import { InlineNotice } from "../../ui/InlineNotice";
import { SelectMenu } from "../../ui/SelectMenu";
import { useResolveRemovalForm } from "./use-resolve-removal-form";
import type { Outcome } from "./use-resolve-removal-form";

type Form = ReturnType<typeof useResolveRemovalForm>;

function OutcomeField({ form, id }: { form: Form; id: string }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[13px] font-semibold text-ink">
        {t("closure.resolve.outcome")}
      </label>
      <SelectMenu
        id={id}
        value={form.outcome}
        onValueChange={(value) => {
          form.setOutcome(value as Outcome);
        }}
        placeholder={t("closure.resolve.choose")}
        options={[
          { value: "recovered_later", label: t("closure.resolve.recoveredLater") },
          { value: "written_off", label: t("closure.resolve.writtenOff") },
        ]}
      />
    </div>
  );
}

function ReasonField({ form, id }: { form: Form; id: string }) {
  const { t } = useTranslation();
  const hint = t("closure.resolve.reasonHint", { min: form.limits.minLength });
  return (
    <>
      <ValidatedTextField
        id={id}
        label={t("closure.resolve.reason")}
        value={form.reason}
        maxLength={form.limits.maxLength}
        aria-describedby={`${id}-hint`}
        validate={(value) => (value.trim().length < form.limits.minLength ? hint : undefined)}
        onChange={(event) => {
          form.setReason(event.currentTarget.value);
        }}
      />
      <p id={`${id}-hint`}>{hint}</p>
    </>
  );
}

function ResolveBody({ form }: { form: Form }) {
  const { t } = useTranslation();
  const id = useId();
  return (
    <div className="flex flex-col gap-3">
      {form.failure && (
        <div role="alert">
          <InlineNotice tone="warning">{t(form.failure)}</InlineNotice>
        </div>
      )}
      <OutcomeField form={form} id={`${id}-outcome`} />
      <ReasonField form={form} id={`${id}-reason`} />
      <div className="flex justify-end">
        <Button aria-disabled={!form.isValid} loading={form.isPending} onClick={form.submit}>
          {t("closure.resolve.submit")}
        </Button>
      </div>
    </div>
  );
}

/** Clears an unrecovered removal with a decision and a reason; the removal stays as it was. */
export function ResolveRemovalDialog({
  removalId,
  refresh,
}: {
  removalId: string;
  refresh: () => void;
}) {
  const { t } = useTranslation();
  const form = useResolveRemovalForm(removalId, refresh);
  return (
    <Dialog
      open={form.isOpen}
      onOpenChange={form.setOpen}
      title={t("closure.resolve.title")}
      description={t("closure.resolve.description")}
      trigger={<Button variant="secondary">{t("closure.resolve.action")}</Button>}
    >
      <ResolveBody form={form} />
    </Dialog>
  );
}
