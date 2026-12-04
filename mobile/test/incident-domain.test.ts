import assert from "node:assert/strict";
import { test } from "node:test";
import { messages } from "@wolbachia/i18n";
import {
  callAvailability,
  commentEvent,
  dial,
  e164,
  incidentEvent,
  IncidentError,
  readCallContacts,
  replyIssue,
  unreadRevision,
} from "../src/features/incidents/domain.ts";
import { ownComment, ownIncident } from "./support/incident-fixtures.ts";
import type { IncidentDraft } from "../src/features/incidents/types.ts";

const draft: IncidentDraft = {
  eventId: "original-event",
  ownerKey: "owner",
  kind: "accident",
  shiftId: null,
  deviceTime: "2026-11-06T12:00:00Z",
  catalogVersion: "catalog",
  rulesVersion: "rules",
  description: "",
  type: null,
  evidence: [],
  gps: null,
};
void test("M12 field copy retains Spanish accents and progress punctuation after Windows edits", () => {
  for (const locale of ["es-MX", "en"] as const) {
    const copy = Object.entries(messages[locale]).filter(([key]) =>
      key.startsWith("mobile.incidents."),
    );
    assert.ok(copy.length);
    assert.ok(copy.every(([, text]) => !text.includes("?")));
  }
  assert.ok(messages["es-MX"]["mobile.incidents.saved"].includes("teléfono"));
});
void test("M12 detail-free accident keeps original identity and no fabricated GPS, scope or delivery", () => {
  const event = incidentEvent(draft);
  assert.equal(event.id, draft.eventId);
  assert.equal(event.device_time, draft.deviceTime);
  assert.equal(event.type, "emergency.accident");
  assert.deepEqual(event.payload, { description: "emergency.accident", evidence_ids: [] });
  assert.equal(event.gps, null);
  assert.throws(() => incidentEvent({ ...draft, kind: "report" }), IncidentError);
});
void test("#327 typed call numbers accept only E.164 and reject URI injection or free text", async () => {
  let opened = "";
  const dialer = {
    open: (uri: string) => {
      opened = uri;
      return Promise.resolve();
    },
  };
  for (const value of [null, "Contact support", "tel:911", "+52 555", "+1?x=4", "911", "+0123"]) {
    assert.equal(e164(value), null);
    assert.equal(await dial(dialer, value), "missing");
  }
  assert.equal(opened, "");
  assert.equal(await dial(dialer, "+15555550199"), "opened");
  assert.equal(opened, "tel:+15555550199");
  assert.equal(
    await dial({ open: () => Promise.reject(new Error("denied")) }, "+15555550100"),
    "unavailable",
  );
  assert.deepEqual(readCallContacts({ contacts: { work_phone: "+15555550100" } }), {
    work: "+15555550100",
    emergency: null,
  });
  assert.deepEqual(readCallContacts({ parameters: [] }), { work: null, emergency: null });
  assert.deepEqual(
    readCallContacts({ contacts: { work_phone: "desk", emergency_phone: "tel:911" } }),
    { work: null, emergency: null },
  );
});
void test("#327 safety policy: emergency reachable while locked or moving, work only unlocked", () => {
  const contacts = { work: "+15555550100", emergency: "+15555550199" };
  assert.equal(callAvailability("emergency", { contacts, isLocked: true }), "available");
  assert.equal(callAvailability("work", { contacts, isLocked: true }), "locked");
  assert.equal(callAvailability("work", { contacts, isLocked: false }), "available");
  const none = { work: null, emergency: null };
  assert.equal(callAvailability("emergency", { contacts: none, isLocked: false }), "missing");
  assert.equal(callAvailability("work", { contacts: none, isLocked: true }), "missing");
});
void test("#327 offline reply keeps its UUID and device time, trims text and has no shift", () => {
  const event = commentEvent({
    id: "reply-uuid",
    incidentId: "incident-uuid",
    text: "  Synthetic reply  ",
    deviceTime: "2026-11-06T12:00:00Z",
    rulesVersion: "rules",
  });
  assert.equal(event.id, "reply-uuid");
  assert.equal(event.type, "incident.comment");
  assert.equal(event.device_time, "2026-11-06T12:00:00Z");
  assert.equal(event.shift_id, null);
  assert.deepEqual(event.payload, { incident_id: "incident-uuid", text: "Synthetic reply" });
  assert.equal(replyIssue("   "), "empty");
  assert.equal(replyIssue("x".repeat(4001)), "tooLong");
  assert.equal(replyIssue("ok"), null);
});
void test("#327 unread follows the read cursor and ignores the courier's own comments", () => {
  const incident = { ...ownIncident(), comments: [ownComment(2), ownComment(3, true)] };
  assert.equal(unreadRevision(incident), 2);
  assert.equal(unreadRevision({ ...incident, last_read_revision: 2 }), null);
});
