import { Send } from "lucide-react-native";
import { useT } from "../../i18n/I18nProvider.tsx";
import { useNavigation } from "../../navigation/NavigationProvider.tsx";
import type { FeatureScreenProps } from "../../navigation/screen-registry.ts";
import { AppHeader } from "../../ui/AppHeader.tsx";
import { InfoNotice } from "../../ui/InfoNotice.tsx";
import { PrimaryButton } from "../../ui/PrimaryButton.tsx";
import { ScreenScaffold } from "../../ui/ScreenScaffold.tsx";
import { SecondaryButton } from "../../ui/SecondaryButton.tsx";
import { TextField } from "../../ui/TextField.tsx";
import { useShiftReply } from "./use-shift-reply.ts";
import type { ShiftReplyModel } from "./use-shift-reply.ts";

function ReplyFooter({ model }: { readonly model: ShiftReplyModel }) {
  const t = useT();
  const { goBack } = useNavigation();
  if (model.phase === "saved")
    return <SecondaryButton label={t("mobile.reply.back")} onPress={goBack} />;
  return (
    <PrimaryButton
      icon={Send}
      label={t("mobile.reply.send")}
      onPress={() => void model.send()}
      isLoading={model.phase === "saving"}
      disabled={model.issue !== null}
      disabledReason={model.issue === "empty" ? t("mobile.reply.empty") : undefined}
    />
  );
}

function ReplyBody({ model }: { readonly model: ShiftReplyModel }) {
  const t = useT();
  return (
    <>
      <InfoNotice tone="info" message={t("mobile.reply.hint")} />
      {model.phase === "saved" ? (
        <InfoNotice tone="success" message={t("mobile.reply.saved")} />
      ) : (
        <TextField
          label={t("mobile.reply.noteLabel")}
          value={model.note}
          onChangeText={model.setNote}
          multiline
          editable={model.phase !== "saving"}
        />
      )}
      {model.phase === "failed" ? (
        <InfoNotice tone="danger" message={t("mobile.reply.saveFailed")} />
      ) : null}
    </>
  );
}

/** Reply to a supervisor observation of a closed shift (#444). */
export function ShiftReplyScreen({ route }: FeatureScreenProps<"shiftReply">) {
  const t = useT();
  const model = useShiftReply(route.shiftId, route.decisionId);
  return (
    <ScreenScaffold
      header={<AppHeader title={t("mobile.reply.title")} />}
      footer={<ReplyFooter model={model} />}
    >
      <ReplyBody model={model} />
    </ScreenScaffold>
  );
}
