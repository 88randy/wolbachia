import { CircleCheck, Clock, MessageCircle } from "lucide-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { statusLabelKey } from "@wolbachia/i18n";
import type { Schemas } from "@wolbachia/api-client";
import { useT } from "../../i18n/I18nProvider.tsx";
import { useTheme } from "../../theme/ThemeProvider.tsx";
import { AppText } from "../../ui/AppText.tsx";
import { kitShadow } from "../../ui/kit-styles.ts";
import { IncidentThread } from "./IncidentThread.tsx";
import type { LocalReply } from "./types.ts";
import { useIncidentReply } from "./use-incident-reply.ts";
import { unreadRevision } from "./domain.ts";

export function IncidentHistoryRow(props: {
  readonly incident: Schemas["OwnIncident"];
  readonly label: string;
  readonly replies: readonly LocalReply[];
  readonly markRead: (incidentId: string, revision: number) => void;
  readonly refresh: () => void;
}) {
  const { incident } = props;
  const t = useT();
  const { theme } = useTheme();
  const [isOpen, setOpen] = useState(false);
  const reply = useIncidentReply(incident.id, props.refresh);
  const isClosed = incident.state !== "open";
  const unread = unreadRevision(incident);
  const Icon = unread !== null ? MessageCircle : isClosed ? CircleCheck : Clock;
  const color = isClosed ? theme.color.status.success.fg : theme.color.status.info.fg;
  return (
    <View className="gap-3 rounded-card border border-line bg-surface p-4" style={kitShadow.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: isOpen }}
        accessibilityLabel={props.label}
        onPress={() => {
          if (!isOpen && unread !== null) props.markRead(incident.id, unread);
          setOpen(!isOpen);
        }}
        className="min-h-14 flex-row items-center gap-3"
      >
        <Icon color={color} size={24} strokeWidth={2.25} />
        <View className="flex-1">
          <AppText variant="bodyStrong">{props.label}</AppText>
          <AppText variant="caption" style={{ color }}>
            {t(statusLabelKey("incident", incident.state))}
          </AppText>
          {unread !== null ? (
            <AppText variant="caption">{t("mobile.incidents.unread")}</AppText>
          ) : null}
        </View>
      </Pressable>
      {isOpen ? (
        <IncidentThread
          incident={incident}
          replies={props.replies}
          reply={isClosed ? null : reply}
        />
      ) : null}
    </View>
  );
}
