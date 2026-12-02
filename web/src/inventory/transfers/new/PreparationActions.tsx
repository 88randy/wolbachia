import { useId } from "react";
import { useTranslation } from "react-i18next";
import { FormFooter } from "../../../components/kit/FormFooter";
import { Button } from "../../../ui/Button";
import { PreparationFailure } from "./PreparationFailure";
import type { NewTransfer } from "./use-new-transfer";

/** A failed or frozen preparation, above the sections (the form keeps what was chosen). */
export function PreparationNotices({ form }: { form: NewTransfer }) {
  const { t } = useTranslation();
  return (
    <>
      <PreparationFailure form={form} />
      {form.isFrozen && (
        <p role="status" className="m-0 text-label text-ink-2">
          {t("transfers.new.frozen")}
        </p>
      )}
    </>
  );
}

/** Sticky footer: what still blocks the transfer on the left, the submit (or retry) right. */
export function PreparationActions({ form }: { form: NewTransfer }) {
  const { t } = useTranslation();
  const blockedId = useId();
  const blocker = form.isFrozen ? undefined : form.blockers[0];
  return (
    <FormFooter status={blocker && <span id={blockedId}>{t(blocker)}</span>}>
      <Button
        type="submit"
        loading={form.isBusy}
        aria-disabled={Boolean(blocker) || undefined}
        aria-describedby={blocker ? blockedId : undefined}
      >
        {t(form.isFrozen ? "common.actions.retry" : "transfers.new.submit")}
      </Button>
    </FormFooter>
  );
}
