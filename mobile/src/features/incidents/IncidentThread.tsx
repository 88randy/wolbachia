import { View } from "react-native";
import type { Schemas } from "@wolbachia/api-client";
import { AppText } from "../../ui/AppText.tsx";
import { IncidentComment } from "./IncidentComment.tsx";
import { IncidentPendingReply } from "./IncidentPendingReply.tsx";
import { IncidentReceipts } from "./IncidentReceipts.tsx";
import { IncidentReply } from "./IncidentReply.tsx";
import type { LocalReply } from "./types.ts";
import type { IncidentReplyModel } from "./use-incident-reply.ts";

/** Server comments, then this phone's replies the server has not returned yet, then receipts. */
export function IncidentThread(props: {
  readonly incident: Schemas["OwnIncident"];
  readonly replies: readonly LocalReply[];
  readonly reply: IncidentReplyModel | null;
}) {
  const { incident } = props;
  const returned = new Set(incident.comments.map((comment) => comment.source_event_id));
  return (
    <View className="gap-2">
      <AppText variant="body">{incident.description}</AppText>
      {incident.comments.map((comment) => (
        <IncidentComment key={comment.id} comment={comment} />
      ))}
      {props.replies
        .filter((reply) => !returned.has(reply.id))
        .map((reply) => (
          <IncidentPendingReply key={reply.id} reply={reply} />
        ))}
      {props.reply ? <IncidentReply reply={props.reply} /> : null}
      <IncidentReceipts receipts={incident.receipts} />
    </View>
  );
}
