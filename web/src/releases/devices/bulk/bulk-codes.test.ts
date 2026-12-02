import { describe, expect, it } from "vitest";
import { MAX_BULK, buildCodes } from "./bulk-codes";

describe("buildCodes", () => {
  it("pads the running number and keeps the prefix", () => {
    expect(buildCodes({ prefix: " RD-", start: 1, quantity: 3 })).toEqual([
      "RD-001",
      "RD-002",
      "RD-003",
    ]);
  });
  it("widens the padding when the numbers grow", () => {
    expect(buildCodes({ prefix: "X", start: 998, quantity: 3 })).toEqual([
      "X0998",
      "X0999",
      "X1000",
    ]);
  });
  it("refuses an empty prefix, a bad quantity and a code over 50 characters", () => {
    expect(buildCodes({ prefix: "", start: 1, quantity: 2 })).toEqual([]);
    expect(buildCodes({ prefix: "A", start: 1, quantity: 0 })).toEqual([]);
    expect(buildCodes({ prefix: "A", start: 1, quantity: MAX_BULK + 1 })).toEqual([]);
    expect(buildCodes({ prefix: "A".repeat(50), start: 1, quantity: 1 })).toEqual([]);
  });
});
