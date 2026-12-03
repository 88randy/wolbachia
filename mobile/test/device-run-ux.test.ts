import assert from "node:assert/strict";
import { test } from "node:test";
import { messages } from "@wolbachia/i18n";
import { resultMessageKey } from "../src/sync/inbox-model.ts";
import { openedNoticeKey } from "../src/features/shift-open/domain.ts";
import { unavailableKey } from "../src/features/incidents/domain.ts";
import type { IncidentState } from "../src/features/incidents/types.ts";
import { EMPTY_INCIDENTS } from "../src/features/incidents/service.ts";
import type { OutboxEvent } from "../src/outbox/outbox-event.ts";
import { componentHarness } from "./support/m-09-render.ts";
import type { RenderNode } from "./support/m-09-render.ts";
import { makeDraft } from "./support/m-08-fixtures.ts";

function opening(result: OutboxEvent["result"]): OutboxEvent {
  return {
    seq: 1,
    status: "rejected",
    attempts: 1,
    lastError: null,
    result,
    envelope: {
      id: "20000000-0000-4000-8000-000000000001",
      type: "shift.open",
      schema_version: 1,
      device_time: "2026-12-03T12:00:00Z",
      payload: {},
      shift_id: null,
      rules_version: "rules",
      catalog_version: "catalog",
      manual_capture: false,
    },
  };
}
function texts(nodes: readonly RenderNode[]): unknown[] {
  return nodes.filter((node) => node.type === "Text").map((node) => node.props.children);
}

void test("a refused opening names the server's reason, and falls back for unknown codes", () => {
  const blocked = { code: "motorcycle_blocked", params: { reason: "pending_severe_review" } };
  assert.equal(
    openedNoticeKey(opening(blocked)),
    "sync.result.motorcycleBlockedPendingSevereReview",
  );
  // An unknown reason keeps the code's own message; an unknown code keeps the generic refusal.
  assert.equal(
    resultMessageKey({ code: "motorcycle_blocked", params: { reason: "new_reason" } }),
    "sync.result.motorcycleBlocked",
  );
  assert.equal(
    openedNoticeKey(opening({ code: "brand_new_code", params: {} })),
    "mobile.shiftOpen.receivedRejected",
  );
  assert.equal(openedNoticeKey(opening(null)), "mobile.shiftOpen.receivedRejected");
});

void test("a repeat check explains its disabled save: correct the earlier check first", () => {
  const { render } = componentHarness({ locale: "es-MX", scheme: "light", fontScale: 1 });
  const footer = (replacesEventId: string | null) =>
    texts(
      render("mobile/src/features/ovitrap-check/CaptureFooter.tsx", "CaptureFooter", {
        draft: makeDraft({ replacesEventId }),
        model: { state: { repeat: {} }, isBusy: false },
        flow: { isLast: true },
      }),
    );
  const hint = messages["es-MX"]["field.hint.correctRepeat"];
  assert.ok(footer(null).includes(hint));
  assert.equal(footer("old-event").includes(hint), false);
});

void test("incident capture says why it is off: other-shift draft, locked app or no scope", () => {
  const state = (patch: Partial<IncidentState>): IncidentState => ({
    ...EMPTY_INCIDENTS,
    ...patch,
  });
  assert.equal(unavailableKey(state({ ready: true, canBegin: true })), null);
  assert.equal(
    unavailableKey(state({ ready: false, canBegin: true })),
    "mobile.incidents.otherShiftDraft",
  );
  assert.equal(unavailableKey(state({ isLocked: true })), "mobile.incidents.locked");
  assert.equal(unavailableKey(state({})), "mobile.incidents.unavailable");
  const { render } = componentHarness({
    locale: "es-MX",
    scheme: "light",
    fontScale: 1,
    stubs: {
      "IncidentCapture.tsx": { IncidentCapture: () => null },
      "IncidentDrafts.tsx": { IncidentDrafts: () => null },
    },
  });
  const nodes = render("mobile/src/features/incidents/IncidentBody.tsx", "IncidentBody", {
    model: { state: state({ ready: false, canBegin: true }) },
    kind: "report",
  });
  assert.ok(texts(nodes).includes(messages["es-MX"]["mobile.incidents.otherShiftDraft"]));
});
