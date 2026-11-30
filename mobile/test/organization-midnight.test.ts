import assert from "node:assert/strict";
import { test } from "node:test";
import { organizationMidnight } from "../src/features/day/organization-midnight.ts";

void test("local midnight keeps the due date when Intl reports hour 24", (context) => {
  const { value: formatToParts } = Object.getOwnPropertyDescriptor(
    Intl.DateTimeFormat.prototype,
    "formatToParts",
  ) as { value: Intl.DateTimeFormat["formatToParts"] };
  context.mock.method(
    Intl.DateTimeFormat.prototype,
    "formatToParts",
    function (this: Intl.DateTimeFormat, at?: number | Date) {
      return formatToParts
        .call(this, at)
        .map((part) =>
          part.type === "hour" && Number(part.value) % 24 === 0 ? { ...part, value: "24" } : part,
        );
    },
  );

  assert.equal(
    organizationMidnight("2026-11-30", "America/Merida"),
    Date.parse("2026-11-30T06:00:00Z"),
  );
});

void test("an invalid organization zone falls back to device midnight", () => {
  assert.equal(
    organizationMidnight("2026-11-30", "Invalid/Zone"),
    new Date(2026, 10, 30).getTime(),
  );
});
