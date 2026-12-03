import type { SubmitEvent } from "react";
import { useTranslation } from "react-i18next";
import { FormFooter } from "../components/kit/FormFooter";
import { FormLayout } from "../components/kit/FormLayout";
import { FormSection } from "../components/kit/FormSection";
import { useFormSheetDirty } from "../components/kit/FormSheet";
import { useChangedFrom } from "../forms/use-changed-from";
import { FormAlert } from "../forms/FormAlert";
import { FormNotice } from "../forms/FormNotice";
import { SubmitButton } from "../forms/SubmitButton";
import { Button } from "../ui/Button";
import { DialogFooter } from "../ui/DialogFooter";
import { ModalDialog } from "../ui/ModalDialog";
import { EntomologyBandFields } from "./EntomologyBandFields";
import { EntomologyBoundFields } from "./EntomologyBoundFields";
import { useBandVersionForm } from "./use-band-version-form";
import type { BandFormState } from "./use-band-version-form";

/** Publishing is immutable: a modal names the consequence before the write. */
function PublishConfirm({ state }: { state: BandFormState }) {
  const { t } = useTranslation();
  const close = () => {
    state.setConfirming(false);
  };
  const consequence = state.draft.isWithdrawal
    ? "rules.bands.withdrawConsequence"
    : "rules.bands.publishConsequence";
  return (
    <ModalDialog title={t("rules.bands.publish")} isBusy={state.isBusy} onClose={close}>
      <p>{t(consequence)}</p>
      <DialogFooter>
        <Button variant="tertiary" disabled={state.isBusy} onClick={close}>
          {t("common.actions.cancel")}
        </Button>
        <Button loading={state.isBusy} onClick={() => void state.publish()}>
          {t("rules.bands.publish")}
        </Button>
      </DialogFooter>
    </ModalDialog>
  );
}

function BandFeedback({ state }: { state: BandFormState }) {
  const { t } = useTranslation();
  if (state.error)
    return (
      <FormAlert
        id="band-version-error"
        ref={state.alertRef}
        title={t("rules.error.title")}
        text={t(state.error)}
      />
    );
  return state.isSaved ? <FormNotice title={t("rules.bands.saved")} /> : null;
}

function submitter(state: BandFormState) {
  return (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    state.setSaved(false);
    if (!state.draft.effectiveDate) {
      state.setError("rules.bands.dateRequired");
      return;
    }
    state.setError(undefined);
    state.setConfirming(true);
  };
}

function BandFooter({ isBusy }: { isBusy: boolean }) {
  const { t } = useTranslation();
  return (
    <FormFooter status={t("rules.bands.publishConsequence")}>
      <SubmitButton
        label={t("rules.bands.publish")}
        busyLabel={t("rules.bands.publishing")}
        isBusy={isBusy}
      />
    </FormFooter>
  );
}

/** "Publicar una versión" in the list's side panel: fields, ranges and a sticky footer. */
export function EntomologyBandVersionForm() {
  const { t } = useTranslation();
  const state = useBandVersionForm();
  const isChanged = useChangedFrom(state.draft);
  useFormSheetDirty(isChanged && !state.isSaved);
  const hasFeedback = state.error !== undefined || state.isSaved;
  return (
    <FormLayout
      label={t("rules.bands.newVersion")}
      surface="plain"
      onSubmit={submitter(state)}
      notices={hasFeedback ? <BandFeedback state={state} /> : undefined}
      footer={<BandFooter isBusy={state.isBusy} />}
    >
      <FormSection title={t("rules.bands.newVersion")}>
        <EntomologyBandFields state={state} />
      </FormSection>
      {!state.draft.isWithdrawal && (
        <FormSection title={t("rules.bands.ranges")} description={t("rules.bands.boundsHint")}>
          <EntomologyBoundFields state={state} />
        </FormSection>
      )}
      {state.isConfirming && <PublishConfirm state={state} />}
    </FormLayout>
  );
}
