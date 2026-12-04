import type { Schemas } from "@wolbachia/api-client";
import type { FieldEventEnvelope } from "../../outbox/outbox-event.ts";
import type { IncidentDraft, IncidentErrorCode, IncidentState } from "./types.ts";

export const MAX_INCIDENT_DESCRIPTION = 4000;
export const MAX_INCIDENT_EVIDENCE = 100;
// B06 requires nonblank description even for the issue's detail-free accident action.
export const ACCIDENT_WITHOUT_DETAILS = "emergency.accident";
export class IncidentError extends Error {
  readonly code: IncidentErrorCode;
  constructor(code: IncidentErrorCode) {
    super(code);
    this.name = "IncidentError";
    this.code = code;
  }
}
function incidentDescription(draft: IncidentDraft): string {
  const description = draft.description.trim();
  if (draft.kind === "report" && !draft.type) throw new IncidentError("type_required");
  if (draft.kind === "report" && !description) throw new IncidentError("description_required");
  if (description.length > MAX_INCIDENT_DESCRIPTION) throw new IncidentError("description_long");
  if (draft.evidence.length > MAX_INCIDENT_EVIDENCE) throw new IncidentError("evidence_limit");
  return description || ACCIDENT_WITHOUT_DETAILS;
}
/** `incident.report` `resource_ref` (docs/sync.md "Scoped incident capture"); the id is the server UUID. */
export interface ResourceRef {
  readonly kind: "motorcycle";
  readonly id: string;
}
function incidentPayload(
  draft: IncidentDraft,
  resourceRef?: ResourceRef,
): FieldEventEnvelope["payload"] {
  return {
    ...(resourceRef === undefined
      ? {}
      : { resource_ref: { kind: resourceRef.kind, id: resourceRef.id } }),
    ...(draft.kind === "report" ? { type_id: draft.type?.current_version_id } : {}),
    description: incidentDescription(draft),
    evidence_ids: draft.evidence.map((photo) => photo.id),
    ...(draft.kind === "accident" && draft.gps
      ? { gps: { lat: draft.gps.lat, lng: draft.gps.lng } }
      : {}),
  };
}
/** Immutable original type version and clocks, never an inferred work scope or delivery receipt. */
export function incidentEvent(draft: IncidentDraft, resourceRef?: ResourceRef): FieldEventEnvelope {
  return {
    id: draft.eventId,
    type: draft.kind === "report" ? "incident.report" : "emergency.accident",
    schema_version: 1,
    device_time: draft.deviceTime,
    shift_id: draft.shiftId,
    gps: draft.gps,
    rules_version: draft.rulesVersion,
    catalog_version: draft.catalogVersion,
    manual_capture: true,
    voids_event_id: null,
    payload: incidentPayload(draft, resourceRef),
  };
}
/** ITU-T E.164 as the backend validates it; anything else never reaches a `tel:` URI. */
const E164 = /^\+[1-9]\d{1,14}$/;
export function e164(value: unknown): string | null {
  return typeof value === "string" && E164.test(value) ? value : null;
}
export type CallPurpose = "work" | "emergency";
export interface CallContacts {
  readonly work: string | null;
  readonly emergency: string | null;
}
export const NO_CONTACTS: CallContacts = { work: null, emergency: null };
/** Typed numbers from the downloaded rules snapshot (`contacts`); absent or invalid is null. */
export function readCallContacts(snapshot: unknown): CallContacts {
  const contacts =
    typeof snapshot === "object" && snapshot !== null && "contacts" in snapshot
      ? (snapshot.contacts as Record<string, unknown> | null)
      : null;
  return {
    work: e164(contacts?.work_phone),
    emergency: e164(contacts?.emergency_phone),
  };
}
/**
 * Why capture is off, as an i18n key; null when it is on. `ready` is false with `canBegin` true
 * only when the selected draft belongs to another shift: it stays on the phone, and the footer
 * offers to begin a new one for this shift.
 */
export function unavailableKey(
  state: IncidentState,
):
  | "mobile.incidents.locked"
  | "mobile.incidents.otherShiftDraft"
  | "mobile.incidents.unavailable"
  | null {
  if (state.ready) return null;
  if (state.isLocked) return "mobile.incidents.locked";
  return state.canBegin ? "mobile.incidents.otherShiftDraft" : "mobile.incidents.unavailable";
}
export type CallAvailability = "available" | "missing" | "locked";
/**
 * Safety policy (#327): the emergency call is reachable whenever a number is configured, even
 * while moving or locked; the work call needs the unlocked, stationary app.
 */
export function callAvailability(
  purpose: CallPurpose,
  input: { readonly contacts: CallContacts; readonly isLocked: boolean },
): CallAvailability {
  if (!input.contacts[purpose]) return "missing";
  return purpose === "work" && input.isLocked ? "locked" : "available";
}
export interface Dialer {
  readonly open: (uri: string) => Promise<void>;
}
export type DialOutcome = "opened" | "unavailable" | "missing" | "locked";
/** Opening a dialer proves neither a completed call nor that help was dispatched. */
export async function dial(dialer: Dialer, number: string | null): Promise<DialOutcome> {
  const valid = e164(number);
  if (!valid) return "missing";
  try {
    await dialer.open(`tel:${valid}`);
    return "opened";
  } catch {
    return "unavailable";
  }
}
export type ReplyIssue = "empty" | "tooLong";
export function replyIssue(text: string): ReplyIssue | null {
  const trimmed = text.trim();
  if (!trimmed) return "empty";
  return trimmed.length > MAX_INCIDENT_DESCRIPTION ? "tooLong" : null;
}
/** `incident.comment` v1: the UUID is generated once per reply, so a replay never duplicates it. */
export function commentEvent(input: {
  readonly id: string;
  readonly incidentId: string;
  readonly text: string;
  readonly deviceTime: string;
  readonly rulesVersion: string;
}): FieldEventEnvelope {
  return {
    id: input.id,
    type: "incident.comment",
    schema_version: 1,
    device_time: input.deviceTime,
    shift_id: null,
    gps: null,
    rules_version: input.rulesVersion,
    catalog_version: "",
    manual_capture: true,
    voids_event_id: null,
    payload: { incident_id: input.incidentId, text: input.text.trim() },
  };
}
/** The newest comment from someone else after the read cursor, or null when all are read. */
export function unreadRevision(incident: Schemas["OwnIncident"]): number | null {
  const unread = incident.comments.filter(
    (comment) => !comment.author_is_me && comment.revision > incident.last_read_revision,
  );
  return unread.at(-1)?.revision ?? null;
}
