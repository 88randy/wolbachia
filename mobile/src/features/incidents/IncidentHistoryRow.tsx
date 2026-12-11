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

function RowSummary({
  label,
  state,
  isUnread,
  color,
}: {
  readonly label: string;
  readonly state: Schemas["OwnIncident"]["state"];
  readonly isUnread: boolean;
  readonly color: string;
}) {
  const t = useT();
  return (
    <View className="flex-1">
      <AppText variant="bodyStrong">{label}</AppText>
      <AppText variant="caption" style={{ color }}>
        {t(statusLabelKey("incident", state))}
      </AppText>
      {isUnread ? <AppText variant="caption">{t("mobile.incidents.unread")}</AppText> : null}
    </View>
  );
}

function RowHeader({
  incident,
  label,
  isOpen,
  onToggle,
}: {
  readonly incident: Schemas["OwnIncident"];
  readonly label: string;
  readonly isOpen: boolean;
  readonly onToggle: () => void;
}) {
  const { theme } = useTheme();
  const isClosed = incident.state !== "open";
  const isUnread = unreadRevision(incident) !== null;
  const Icon = isUnread ? MessageCircle : isClosed ? CircleCheck : Clock;
  const color = isClosed ? theme.color.status.success.fg : theme.color.status.info.fg;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: isOpen }}
      accessibilityLabel={label}
      onPress={onToggle}
      className="min-h-14 flex-row items-center gap-3"
    >
      <Icon color={color} size={24} strokeWidth={2.25} />
      <RowSummary label={label} state={incident.state} isUnread={isUnread} color={color} />
    </Pressable>
  );
}

interface RowProps {
  readonly incident: Schemas["OwnIncident"];
  readonly label: string;
  readonly replies: readonly LocalReply[];
  readonly markRead: (incidentId: string, revision: number) => void;
  readonly refresh: () => void;
}

/** Opening a row with an unread answer marks that revision as read. */
function markIfUnread(props: RowProps, isOpen: boolean): void {
  const unread = unreadRevision(props.incident);
  if (!isOpen && unread !== null) props.markRead(props.incident.id, unread);
}

export function IncidentHistoryRow(props: RowProps) {
  const { incident } = props;
  const [isOpen, setOpen] = useState(false);
  const reply = useIncidentReply(incident.id, props.refresh);
  return (
    <View className="gap-3 rounded-card border border-line bg-surface p-4" style={kitShadow.card}>
      <RowHeader
        incident={incident}
        label={props.label}
        isOpen={isOpen}
        onToggle={() => {
          markIfUnread(props, isOpen);
          setOpen(!isOpen);
        }}
      />
      {isOpen ? (
        <IncidentThread
          incident={incident}
          replies={props.replies}
          reply={incident.state === "open" ? reply : null}
        />
      ) : null}
    </View>
  );
}
