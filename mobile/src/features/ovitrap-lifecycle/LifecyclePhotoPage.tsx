import { Camera, Undo2, X } from "lucide-react-native";
import { useT } from "../../i18n/I18nProvider.tsx";
import { InfoNotice } from "../../ui/InfoNotice.tsx";
import { SecondaryButton } from "../../ui/SecondaryButton.tsx";
import { StepQuestion } from "../field-ui/StepQuestion.tsx";
import type { LifecycleProps } from "./model.ts";

function DiscardButtons({ model, draft }: LifecycleProps) {
  const t = useT();
  return draft.evidence.map((item, index) => (
    <SecondaryButton
      key={item.id}
      icon={X}
      label={t("field.lifecycle.discardPhoto", { number: index + 1 })}
      disabled={model.isBusy}
      onPress={() => {
        void model.run(() => model.service.removeEvidence(item.id, draft.eventId), draft.eventId);
      }}
    />
  ));
}

function RestoreButton({ model, draft }: LifecycleProps) {
  const t = useT();
  if (draft.discardedEvidence.length === 0) return null;
  return (
    <SecondaryButton
      icon={Undo2}
      label={t("field.lifecycle.restorePhoto")}
      disabled={model.isBusy}
      onPress={() => {
        void model.run(() => model.service.undoEvidence(draft.eventId), draft.eventId);
      }}
    />
  );
}

/** "Toma una foto": the photo is kept on the phone; a wrong one can be taken out. */
export function LifecyclePhotoPage({ model, draft }: LifecycleProps) {
  const t = useT();
  return (
    <>
      <StepQuestion
        title={t("field.lifecycle.photoQuestion")}
        hint={t("field.lifecycle.photoHint")}
      />
      <SecondaryButton
        icon={Camera}
        label={t(draft.evidence.length ? "field.open.photoAgain" : "field.open.photoTake")}
        disabled={model.isBusy || !model.state}
        onPress={() => {
          void model.run(() => model.service.captureEvidence(draft.eventId), draft.eventId);
        }}
      />
      <DiscardButtons model={model} draft={draft} />
      {draft.evidence.length > 0 ? (
        <InfoNotice tone="success" message={t("field.open.photoSaved")} />
      ) : null}
      <RestoreButton model={model} draft={draft} />
    </>
  );
}
