import { useId } from "react";
import { useTranslation } from "react-i18next";
import { FormActions } from "../../../components/templates/FormGrid";
import { Button } from "../../../ui/Button";
import { PreparationFailure } from "./PreparationFailure";
import type { NewTransfer } from "./use-new-transfer";

export function PreparationActions({ form }: { form: NewTransfer }) {
  const { t } = useTranslation();
  const blockedId = useId();
  const blocker = form.isFrozen ? undefined : form.blockers[0];
  return (
    <>
      <PreparationFailure form={form} />
      {form.isFrozen && <p role="status">{t("transfers.new.frozen")}</p>}
      <FormActions>
        {blocker && (
          <p id={blockedId} className="m-0 mr-auto text-sm text-ink-2">
            {t(blocker)}
          </p>
        )}
        <Button
          type="submit"
          loading={form.isBusy}
          aria-disabled={Boolean(blocker) || undefined}
          aria-describedby={blocker ? blockedId : undefined}
        >
          {t(form.isFrozen ? "common.actions.retry" : "transfers.new.submit")}
        </Button>
      </FormActions>
    </>
  );
}
