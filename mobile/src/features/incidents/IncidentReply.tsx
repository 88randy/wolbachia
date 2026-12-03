import { Send } from "lucide-react-native";
import { View } from "react-native";
import { useT } from "../../i18n/I18nProvider.tsx";
import { InfoNotice } from "../../ui/InfoNotice.tsx";
import { SecondaryButton } from "../../ui/SecondaryButton.tsx";
import { TextField } from "../../ui/TextField.tsx";
import { MAX_INCIDENT_DESCRIPTION } from "./domain.ts";
import type { IncidentReplyModel } from "./use-incident-reply.ts";

/** Saved on the phone first; the sync engine sends it when there is signal. */
export function IncidentReply({ reply }: { readonly reply: IncidentReplyModel }) {
  const t = useT();
  return (
    <View className="gap-2">
      <TextField
        label={t("mobile.incidents.replyLabel")}
        placeholder={t("mobile.incidents.replyLabel")}
        value={reply.text}
        onChangeText={reply.setText}
        editable={!reply.isSaving}
        multiline
        maxLength={MAX_INCIDENT_DESCRIPTION}
      />
      <SecondaryButton
        icon={Send}
        label={t("mobile.incidents.replySave")}
        disabled={!reply.text.trim()}
        isLoading={reply.isSaving}
        onPress={() => {
          void reply.send();
        }}
      />
      {reply.errorKey ? <InfoNotice tone="danger" message={t(reply.errorKey)} /> : null}
    </View>
  );
}
