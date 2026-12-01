import { messages, type Locale } from "@wolbachia/i18n";
import { describe, expect, it } from "vitest";
import { notificationMessageKey } from "./notification-labels";

describe("field event notification messages", () => {
  it.each([
    ["field.event_rejected", "es-MX", "Una captura fue rechazada. Revisa el registro disponible."],
    ["field.event_rejected", "en", "A capture was rejected. Review the available record."],
    [
      "field.event_in_review",
      "es-MX",
      "Una captura está en revisión. Revisa el registro disponible.",
    ],
    ["field.event_in_review", "en", "A capture is under review. Review the available record."],
    [
      "field.critical_event",
      "es-MX",
      "Una captura requiere atención prioritaria. Revisa el registro disponible.",
    ],
    [
      "field.critical_event",
      "en",
      "A capture requires priority attention. Review the available record.",
    ],
  ] as const)("translates %s in %s", (code, locale: Locale, expected) => {
    expect(messages[locale][notificationMessageKey(code)]).toBe(expected);
  });
});
