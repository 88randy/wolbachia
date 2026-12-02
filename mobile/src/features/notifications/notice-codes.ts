import type { MessageKey } from "@wolbachia/i18n";

/** What tapping a notice does. A code the phone has no screen for opens the read-only detail. */
export type NoticeTarget =
  | { readonly kind: "shiftReply"; readonly shiftId: string; readonly decisionId: string }
  | { readonly kind: "detail" };

export interface NoticeView {
  readonly messageKey: MessageKey;
  readonly actionKey: "mobile.notices.reply" | "mobile.notices.view";
  readonly target: NoticeTarget;
}

/** One closed message per registered code (`backend/notifications/codes.py`); no server prose. */
const MESSAGE_KEYS: Readonly<Record<string, MessageKey>> = {
  "field.event_rejected": "notifications.message.fieldEventRejected",
  "field.event_in_review": "notifications.message.fieldEventInReview",
  "field.critical_event": "notifications.message.fieldCriticalEvent",
  "incident.created": "notifications.message.incidentCreated",
  "incident.comment": "notifications.message.incidentComment",
  "incident.reassigned": "notifications.message.incidentReassigned",
  "incident.severity_changed": "notifications.message.incidentSeverityChanged",
  "incident.closed": "notifications.message.incidentClosed",
  "incident.escalated": "notifications.message.incidentEscalated",
  "incident.critical_source": "notifications.message.incidentCriticalSource",
  "incident.critical_review": "notifications.message.incidentCriticalReview",
  "incident.severe_fault": "notifications.message.incidentSevereFault",
  "training.certification_expired": "notifications.message.certificationExpired",
  "training.third_adverse": "notifications.message.thirdAdverse",
  "notification.system": "notifications.message.system",
  "shift.observed": "notifications.message.shiftObserved",
  "shift.approved": "notifications.message.shiftApproved",
  "shift.reply_received": "notifications.message.shiftReplyReceived",
  "relocation.pending": "notifications.message.relocationPending",
  "relocation.decided": "notifications.message.relocationDecided",
  "permit.suspended": "notifications.message.permitSuspended",
  "device.not_uploading": "notifications.message.deviceNotUploading",
};

/** Shown for a code a newer server sends and this app does not know yet: never a crash. */
export const UNKNOWN_NOTICE_KEY: MessageKey = "notifications.inbox.unknown";

export function noticeView(code: string, params: Readonly<Record<string, string>>): NoticeView {
  const messageKey = MESSAGE_KEYS[code] ?? UNKNOWN_NOTICE_KEY;
  const { shift_id: shiftId, decision_id: decisionId } = params;
  if (code === "shift.observed" && shiftId !== undefined && decisionId !== undefined) {
    return {
      messageKey,
      actionKey: "mobile.notices.reply",
      target: { kind: "shiftReply", shiftId, decisionId },
    };
  }
  return { messageKey, actionKey: "mobile.notices.view", target: { kind: "detail" } };
}
