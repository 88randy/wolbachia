import { describe, expect, it } from "vitest";
import { formatMoney } from "./format-number";

describe("formatMoney", () => {
  it("formats an amount in its own currency and the interface language", () => {
    expect(formatMoney("1234.5", "MXN", "es-MX")).toBe("$1,234.50");
    expect(formatMoney("25.00", "USD", "es-MX")).toBe("USD\u00a025.00");
    expect(formatMoney("25.00", "USD", "en")).toBe("$25.00");
    expect(formatMoney("25.00", "MXN", "en")).toBe("MX$25.00");
  });

  it("uses the decimals of the currency", () => {
    expect(formatMoney("1500", "JPY", "en")).toBe("¥1,500");
    expect(formatMoney("1.5", "KWD", "en")).toBe("KWD\u00a01.500");
  });
});
