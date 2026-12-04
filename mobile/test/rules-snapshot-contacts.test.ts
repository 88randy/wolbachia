import assert from "node:assert/strict";
import { test } from "node:test";
import { readRulesSnapshot } from "../src/features/shift-open/catalog-snapshot.ts";
import { readCallContacts } from "../src/features/incidents/domain.ts";

// Regression (#327 device run 2026-12-03): the shift-open download stored only version and
// parameters, so the call buttons never saw the organization's numbers.
void test("the downloaded rules snapshot keeps the call contacts for the incident screens", () => {
  const stored = JSON.parse(
    JSON.stringify(
      readRulesSnapshot({
        version: "v1",
        next_change_at: null,
        parameters: [],
        contacts: { work_phone: "+15555550100", emergency_phone: "+15555550199" },
      }),
    ),
  ) as unknown;

  assert.deepEqual(readCallContacts(stored), {
    work: "+15555550100",
    emergency: "+15555550199",
  });
});

void test("a rules snapshot without contacts still parses and reports no numbers", () => {
  const stored = readRulesSnapshot({ version: "v1", parameters: [] });

  assert.deepEqual(readCallContacts(stored), { work: null, emergency: null });
});
