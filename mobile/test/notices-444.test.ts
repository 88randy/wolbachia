import assert from "node:assert/strict";
import { test } from "node:test";
import { messages } from "@wolbachia/i18n";
import { noticeView, UNKNOWN_NOTICE_KEY } from "../src/features/notifications/notice-codes.ts";
import { readNotice } from "../src/features/notifications/notice-contract.ts";
import {
  noticeBundleStatements,
  noticeChangeStatements,
  parseStoredNotices,
} from "../src/features/notifications/projection-state.ts";
import { replyEvent, replyIssue } from "../src/features/shift-reply/reply-event.ts";

const SHIFT = "10000000-0000-4000-8000-000000000001";
const DECISION = "10000000-0000-4000-8000-000000000002";
const NEW_CODES = [
  "shift.observed",
  "shift.approved",
  "shift.reply_received",
  "relocation.pending",
  "relocation.decided",
  "permit.suspended",
  "device.not_uploading",
];

function row(code: string, id: string, params: Record<string, string> = {}) {
  return {
    id,
    kind: "system",
    code,
    params,
    created_at: "2026-12-01T10:00:00Z",
    read_at: null,
    object_ref: null,
  };
}

void test("every operation code has a translated message in es-MX and en", () => {
  for (const code of NEW_CODES) {
    const { messageKey } = noticeView(code, {});
    assert.notEqual(messageKey, UNKNOWN_NOTICE_KEY, code);
    for (const locale of ["es-MX", "en"] as const) {
      assert.ok(messages[locale][messageKey], `${locale} ${messageKey}`);
    }
  }
});

void test("an observed shift opens the reply screen; decisions open the read-only detail", () => {
  const observed = noticeView("shift.observed", { shift_id: SHIFT, decision_id: DECISION });
  assert.deepEqual(observed.target, { kind: "shiftReply", shiftId: SHIFT, decisionId: DECISION });
  assert.equal(observed.actionKey, "mobile.notices.reply");
  // Without its ids the notice cannot open the reply screen: it falls back to the detail.
  assert.equal(noticeView("shift.observed", {}).target.kind, "detail");
  for (const code of ["shift.approved", "relocation.decided", "permit.suspended"]) {
    assert.equal(noticeView(code, {}).target.kind, "detail", code);
  }
});

void test("an unknown future code renders the generic notice instead of failing", () => {
  const view = noticeView("something.new_from_the_server", { anything: "x" });
  assert.equal(view.messageKey, UNKNOWN_NOTICE_KEY);
  assert.equal(view.target.kind, "detail");
});

void test("rows are read defensively and a malformed one is dropped", () => {
  assert.equal(readNotice(null), null);
  assert.equal(readNotice({ ...row("shift.observed", "a"), created_at: "nope" }), null);
  const parsed = readNotice(row("shift.observed", "a", { shift_id: SHIFT, n: 1 as never }));
  assert.deepEqual(parsed?.params, { shift_id: SHIFT });
});

void test("bootstrap replaces the list and an absent section leaves it alone", () => {
  assert.deepEqual(noticeBundleStatements({}), []);
  const statements = noticeBundleStatements({ notifications: [row("shift.approved", "A1"), 5] });
  assert.equal(statements.length, 2);
  assert.match(statements[0]?.sql ?? "", /DELETE FROM kv/);
  assert.equal(statements[1]?.params?.[0], "notice:a1");
});

void test("a change page upserts by id with a sequence guard and skips mismatched identities", () => {
  const change = (sequence: number, id: string, resourceId = id) => ({
    sequence,
    action: "upsert",
    resource_type: "notification",
    resource_id: resourceId,
    data: row("shift.observed", id, { shift_id: SHIFT, decision_id: DECISION }),
  });
  const statements = noticeChangeStatements({
    notifications: [change(7, "n1"), change(8, "n2", "other")],
  });
  assert.equal(statements.length, 1);
  assert.match(statements[0]?.sql ?? "", /json_extract\(excluded.value,'\$.sequence'\)>/);
  assert.equal(statements[0]?.params?.[2], 0);
});

void test("stored notices come back newest first and corrupt rows are skipped", () => {
  const stored = (id: string, at: string) =>
    JSON.stringify({ sequence: 1, raw: { ...row("shift.approved", id), created_at: at } });
  const list = parseStoredNotices([
    stored("old", "2026-12-01T08:00:00Z"),
    "{not json",
    stored("new", "2026-12-01T12:00:00Z"),
  ]);
  assert.deepEqual(
    list.map((notice) => notice.id),
    ["new", "old"],
  );
});

void test("the reply is a closed-shift event carrying the observed decision, queued with a stable id", () => {
  assert.equal(replyIssue("  "), "empty");
  assert.equal(replyIssue("x".repeat(501)), "tooLong");
  assert.equal(replyIssue("Photo retaken"), null);
  const event = replyEvent({
    id: "10000000-0000-4000-8000-000000000003",
    shiftId: SHIFT,
    decisionId: DECISION,
    note: "  Photo retaken ",
    deviceTime: "2026-12-01T12:00:00Z",
    rulesVersion: "r1",
  });
  assert.equal(event.type, "shift.observation_reply");
  assert.equal(event.shift_id, SHIFT);
  assert.deepEqual(event.payload, { decision_id: DECISION, note: "Photo retaken" });
  for (const key of ["shiftNotObserved", "observationSuperseded"]) {
    assert.ok(messages["es-MX"][`sync.result.${key}` as keyof (typeof messages)["es-MX"]]);
  }
});
