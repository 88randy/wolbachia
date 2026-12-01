import assert from "node:assert/strict";
import { test } from "node:test";
import { messages } from "@wolbachia/i18n";
import type { OutboxEvent } from "../src/outbox/outbox-event.ts";
import type { OutboxStatus } from "../src/outbox/outbox-status.ts";
import { componentHarness, minHeightOf } from "./support/m-09-render.ts";
import type { RenderNode } from "./support/m-09-render.ts";

const FEATURE = "mobile/src/features/motorcycle-change/";

function event(status: OutboxStatus, result: OutboxEvent["result"]): OutboxEvent {
  return {
    seq: 1,
    status,
    attempts: 0,
    lastError: null,
    result,
    envelope: {
      id: "10000000-0000-4000-8000-000000000389",
      type: "shift.motorcycle_change",
      schema_version: 1,
      device_time: "2026-12-01T12:00:00Z",
      payload: {},
      shift_id: "10000000-0000-4000-8000-000000000390",
      rules_version: "r",
      catalog_version: "c",
      manual_capture: true,
    },
  };
}
function texts(nodes: readonly RenderNode[]): string[] {
  return nodes.flatMap((node) =>
    typeof node.props.children === "string" ? [node.props.children] : [],
  );
}

void test("the change and its report show different words for phone, received, review and rejection, with the server code translated", () => {
  for (const locale of ["es-MX", "en"] as const) {
    const render = componentHarness({ locale, scheme: "light", fontScale: 1.3 }).render;
    const view = (item: OutboxEvent, kind: "change" | "incident") =>
      texts(
        render(`${FEATURE}ChangeOutcome.tsx`, "ChangeOutcome", {
          event: item,
          kind,
          title: kind === "change" ? "motoChange.saved.change" : "motoChange.saved.incident",
          current: "M-03",
        }),
      );
    const m = messages[locale];
    assert.ok(view(event("pending", null), "change").includes(m["motoChange.status.phone"]));
    assert.ok(view(event("sent", null), "change").includes(m["motoChange.status.received"]));
    const reviewed = view(event("in_review", { code: "odometer_decreased", params: {} }), "change");
    assert.ok(reviewed.includes(m["motoChange.status.inReview"]));
    assert.ok(reviewed.includes(m["sync.result.odometerDecreased"]));
    const rejected = view(event("rejected", { code: "motorcycle_blocked", params: {} }), "change");
    assert.ok(rejected.includes(m["motoChange.status.rejected"].replace("{code}", "M-03")));
    assert.ok(rejected.includes(m["sync.result.motorcycleBlocked"]));
    // The report's rejection never claims the motorcycle change failed.
    const report = view(event("rejected", { code: "invalid_payload", params: {} }), "incident");
    assert.ok(report.includes(m["motoChange.status.rejectedIncident"]));
    assert.ok(!report.includes(m["motoChange.status.rejected"].replace("{code}", "M-03")));
  }
});

void test("a disabled Next says why and meets the 48 dp target at 130 percent text", () => {
  for (const locale of ["es-MX", "en"] as const) {
    const render = componentHarness({ locale, scheme: "dark", fontScale: 1.3 }).render;
    const model = { isBusy: false, issueOf: () => "sameMotorcycle", next: () => undefined };
    const nodes = render(`${FEATURE}NextButton.tsx`, "NextButton", { model, step: "motorcycle" });
    const button = nodes.find((node) => node.props.accessibilityRole === "button");
    assert.ok(button);
    assert.equal((button.props.accessibilityState as { disabled: boolean }).disabled, true);
    assert.ok(minHeightOf(button) >= 48);
    assert.ok(texts(nodes).includes(messages[locale]["motoChange.issue.sameMotorcycle"]));
  }
});
