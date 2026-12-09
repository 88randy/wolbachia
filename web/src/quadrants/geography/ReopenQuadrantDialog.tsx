import { useId } from "react";
import { useTranslation } from "react-i18next";
import { ValidatedTextField } from "../../forms/ValidatedTextField";
import { Button } from "../../ui/Button";
import { Dialog } from "../../ui/Dialog";
import { InlineNotice } from "../../ui/InlineNotice";
import { useReopenQuadrant } from "./use-reopen-quadrant";

type Form = ReturnType<typeof useReopenQuadrant>;

function ReasonField({ form }: { form: Form }) {
  const { t } = useTranslation();
  const id = useId();
  const hint = t("geography.reopen.reasonHint", { min: form.limits.minLength });
  return (
    <>
      <ValidatedTextField
        id={`${id}-reason`}
        label={t("geography.reopen.reason")}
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

function ReopenBody({ form }: { form: Form }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-3">
      {form.failure && (
        <div role="alert">
          <InlineNotice tone="warning">{t(form.failure)}</InlineNotice>
        </div>
      )}
      <ReasonField form={form} />
      <div className="flex justify-end">
        <Button aria-disabled={!form.isValid} loading={form.isPending} onClick={form.submit}>
          {t("geography.reopen.submit")}
        </Button>
      </div>
    </div>
  );
}

/** Opens a closed quadrant again with a required reason; the closure stays in the history. */
export function ReopenQuadrantDialog({
  code,
  quadrant,
  refresh,
}: {
  code: string;
  quadrant: { id: string; revision: number };
  refresh: () => void;
}) {
  const { t } = useTranslation();
  const form = useReopenQuadrant(quadrant, refresh);
  return (
    <Dialog
      open={form.isOpen}
      onOpenChange={form.setOpen}
      title={t("geography.reopen.title", { code })}
      description={t("geography.reopen.description")}
      trigger={<Button variant="secondary">{t("geography.reopen.action")}</Button>}
    >
      <ReopenBody form={form} />
    </Dialog>
  );
}
