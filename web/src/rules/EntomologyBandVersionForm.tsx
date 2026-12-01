import { useTranslation } from "react-i18next";
import { FormAlert } from "../forms/FormAlert";
import { FormNotice } from "../forms/FormNotice";
import { SubmitButton } from "../forms/SubmitButton";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { DialogFooter } from "../ui/DialogFooter";
import { ModalDialog } from "../ui/ModalDialog";
import { EntomologyBandFields } from "./EntomologyBandFields";
import { EntomologyBoundFields } from "./EntomologyBoundFields";
import { useBandVersionForm } from "./use-band-version-form";

// eslint-disable-next-line max-lines-per-function -- Keep the publication fields and confirmation together.
export function EntomologyBandVersionForm() {
  const { t } = useTranslation();
  const state = useBandVersionForm();
  return (
    <Card title={t("rules.bands.newVersion")}>
      <form
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          state.setSaved(false);
          if (!state.draft.effectiveDate) {
            state.setError("rules.bands.dateRequired");
            return;
          }
          state.setError(undefined);
          state.setConfirming(true);
        }}
      >
        <EntomologyBandFields state={state} />
        {!state.draft.isWithdrawal && <EntomologyBoundFields state={state} />}
        {state.error && (
          <FormAlert
            id="band-version-error"
            ref={state.alertRef}
            title={t("rules.error.title")}
            text={t(state.error)}
          />
        )}
        {state.isSaved && <FormNotice title={t("rules.bands.saved")} />}
        <SubmitButton
          label={t("rules.bands.publish")}
          busyLabel={t("rules.bands.publishing")}
          isBusy={state.isBusy}
        />
      </form>
      {state.isConfirming && (
        <ModalDialog
          title={t("rules.bands.publish")}
          isBusy={state.isBusy}
          onClose={() => {
            state.setConfirming(false);
          }}
        >
          <p>
            {t(
              state.draft.isWithdrawal
                ? "rules.bands.withdrawConsequence"
                : "rules.bands.publishConsequence",
            )}
          </p>
          <DialogFooter>
            <Button
              variant="tertiary"
              disabled={state.isBusy}
              onClick={() => {
                state.setConfirming(false);
              }}
            >
              {t("common.actions.cancel")}
            </Button>
            <Button
              loading={state.isBusy}
              onClick={() => {
                void state.publish();
              }}
            >
              {t("rules.bands.publish")}
            </Button>
          </DialogFooter>
        </ModalDialog>
      )}
    </Card>
  );
}
