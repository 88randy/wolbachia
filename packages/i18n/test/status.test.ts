import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { messages, STATUS_REGISTRY, statusOf } from "../src/index.ts";
import type { StatusPresentation } from "../src/index.ts";

const entries: [string, StatusPresentation][] = Object.entries(STATUS_REGISTRY).flatMap(
  ([domain, states]) =>
    Object.entries(states as Record<string, StatusPresentation>).map(
      ([state, status]): [string, StatusPresentation] => [`${domain}.${state}`, status],
    ),
);

void describe("status registry", () => {
  void test("every registry state has a label in every locale", () => {
    for (const [name, status] of entries) {
      const missing = Object.values(messages).filter((catalog) => !catalog[status.labelKey]);
      assert.equal(missing.length, 0, `${name} -> ${status.labelKey}`);
    }
  });

  void test("an unknown state has no presentation, so the badge falls back to neutral", () => {
    assert.equal(statusOf("shift", "not-a-state"), undefined);
    assert.deepEqual(statusOf("incident", "escalated"), {
      tone: "critical",
      labelKey: "incidents.workspace.escalated",
    });
  });
});
