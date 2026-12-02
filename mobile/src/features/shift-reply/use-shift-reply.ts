import { randomUUID } from "expo-crypto";
import { useRef, useState } from "react";
import { useServices } from "../../app/services-context.ts";
import { replyEvent, replyIssue } from "./reply-event.ts";
import type { ReplyIssue } from "./reply-event.ts";

export type ReplyPhase = "editing" | "saving" | "saved" | "failed";

export interface ShiftReplyModel {
  readonly note: string;
  readonly setNote: (note: string) => void;
  readonly phase: ReplyPhase;
  readonly issue: ReplyIssue | null;
  readonly send: () => Promise<void>;
}

/**
 * The reply is saved on the phone first and sent when there is signal (offline-first). The event
 * id is created once per screen, so a second tap or a retry never creates a second reply.
 */
export function useShiftReply(shiftId: string, decisionId: string): ShiftReplyModel {
  const { engine, kv } = useServices();
  const eventId = useRef(randomUUID());
  const [note, setNote] = useState("");
  const [phase, setPhase] = useState<ReplyPhase>("editing");
  const issue = replyIssue(note);

  const send = async () => {
    if (issue !== null || phase === "saving" || phase === "saved") return;
    setPhase("saving");
    try {
      const saved = await kv.get("shift_open_rules");
      const rulesVersion = saved === null ? "" : (JSON.parse(saved) as { version: string }).version;
      const deviceTime = new Date().toISOString();
      await engine.enqueue(
        replyEvent({ id: eventId.current, shiftId, decisionId, note, deviceTime, rulesVersion }),
      );
      setPhase("saved");
    } catch {
      setPhase("failed");
    }
  };
  return { note, setNote, phase, issue, send };
}
