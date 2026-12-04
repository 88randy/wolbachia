import { View } from "react-native";
import type { MessageKey } from "@wolbachia/i18n";
import { useT } from "../../i18n/I18nProvider.tsx";
import { AppText } from "../../ui/AppText.tsx";
import type { LocalReply } from "./types.ts";

function statusKey(reply: LocalReply): MessageKey {
  if (reply.status === "sent") return "mobile.incidents.serverReceived";
  if (reply.status === "in_review") return "mobile.incidents.reviewPending";
  if (reply.status === "rejected")
    return reply.resultCode === "incident_comment_closed"
      ? "mobile.incidents.replyClosed"
      : "mobile.incidents.rejected";
  return "mobile.incidents.saved";
}

/** A reply in the outbox: its transport status, never a claim that someone read it. */
export function IncidentPendingReply({ reply }: { readonly reply: LocalReply }) {
  const t = useT();
  return (
    <View className="gap-0.5 rounded-2xl border border-line p-3">
      <AppText variant="bodyStrong">{t("mobile.incidents.you")}</AppText>
      <AppText variant="caption" tone="secondary">
        {t(statusKey(reply))}
      </AppText>
      <AppText variant="body">{reply.text}</AppText>
    </View>
  );
}
