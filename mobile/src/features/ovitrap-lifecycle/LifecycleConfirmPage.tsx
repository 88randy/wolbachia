import { MapPin } from "lucide-react-native";
import { View } from "react-native";
import { useLocale, useT } from "../../i18n/I18nProvider.tsx";
import { AppText } from "../../ui/AppText.tsx";
import { InfoNotice } from "../../ui/InfoNotice.tsx";
import { SecondaryButton } from "../../ui/SecondaryButton.tsx";
import { kitShadow } from "../../ui/kit-styles.ts";
import { ChoiceRow } from "../field-ui/ChoiceRow.tsx";
import { StepQuestion } from "../field-ui/StepQuestion.tsx";
import { catalogLabel } from "../ovitrap-check/labels.ts";
import { P15Screen } from "./P15Screen.tsx";
import { newLabelMessage } from "./labels.ts";
import { P16Screen } from "./P16Screen.tsx";
import { P17Screen } from "./P17Screen.tsx";
import type { LifecycleProps } from "./model.ts";
import { useAutoGps } from "./use-auto-gps.ts";

function Extra(props: LifecycleProps) {
  if (props.draft.kind === "replace") return <P15Screen />;
  if (props.draft.kind === "relocate") return <P16Screen {...props} />;
  return <P17Screen />;
}

/** Replacing: the code of the new trap's label, so the courier checks it before saving. */
function NewLabelLine({ draft }: Pick<LifecycleProps, "draft">) {
  const t = useT();
  if (draft.kind !== "replace" || !draft.labelScanned) return null;
  return <AppText variant="bodyStrong">{newLabelMessage(t, draft)}</AppText>;
}

function SummaryCard({ draft }: Pick<LifecycleProps, "draft">) {
  const t = useT();
  const locale = useLocale();
  const reason = draft.catalog?.[draft.kind].find((item) => item.code === draft.reasonCode);
  return (
    <View className="gap-2 rounded-card border border-line bg-surface p-4" style={kitShadow.card}>
      <AppText variant="h2">
        {t("field.lifecycle.confirmPoint", { code: draft.point.code })}
      </AppText>
      <AppText variant="bodyStrong">{t(`field.lifecycle.kind.${draft.kind}`)}</AppText>
      {reason ? <AppText>{catalogLabel(reason, locale)}</AppText> : null}
      <NewLabelLine draft={draft} />
      {draft.recovery ? <AppText>{t(`field.lifecycle.recovery.${draft.recovery}`)}</AppText> : null}
      <AppText tone="secondary">
        {t("field.lifecycle.photosCount", { count: draft.evidence.length })}
      </AppText>
    </View>
  );
}

function GpsBlock({ model, draft }: Pick<LifecycleProps, "model" | "draft">) {
  const t = useT();
  if (draft.gps) return <InfoNotice tone="success" message={t("field.lifecycle.gpsReady")} />;
  return (
    <>
      <InfoNotice tone="warning" message={t("field.lifecycle.gpsMissing")} />
      <SecondaryButton
        icon={MapPin}
        label={t("field.lifecycle.gpsRetry")}
        disabled={model.isBusy}
        onPress={() => {
          void model.run(() => model.service.refreshGps(draft.eventId), draft.eventId);
        }}
      />
    </>
  );
}

function GateBlock({ model, draft }: Pick<LifecycleProps, "model" | "draft">) {
  const t = useT();
  const gate = model.state?.gate;
  return (
    <>
      {gate === "review" || draft.reviewAcknowledged ? (
        <ChoiceRow
          label={t("field.lifecycle.acknowledge")}
          isSelected={draft.reviewAcknowledged}
          disabled={model.isBusy}
          onPress={() => {
            model.edit({ reviewAcknowledged: !draft.reviewAcknowledged }, draft.eventId);
          }}
        />
      ) : null}
      {gate && gate !== "review" ? (
        <InfoNotice
          tone="warning"
          message={t(
            gate === "training" ? "field.lifecycle.needTraining" : "field.lifecycle.incomplete",
          )}
        />
      ) : null}
    </>
  );
}

/** Last page: what you are about to save, the location, and the review notice when it applies. */
export function LifecycleConfirmPage(props: LifecycleProps) {
  const { model, draft } = props;
  const t = useT();
  useAutoGps(props);
  return (
    <>
      <StepQuestion title={t("field.lifecycle.confirmQuestion")} />
      <SummaryCard draft={draft} />
      <Extra {...props} />
      <GpsBlock model={model} draft={draft} />
      <GateBlock model={model} draft={draft} />
    </>
  );
}
