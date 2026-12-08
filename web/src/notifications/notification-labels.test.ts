import { messages, type Locale } from "@wolbachia/i18n";
import { describe, expect, it } from "vitest";
import { notificationDestination } from "./notification-destination";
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

describe("export notices", () => {
  it.each([
    ["export.ready", "es-MX", "Tu archivo oficial está listo."],
    ["export.ready", "en", "Your official file is ready."],
    ["export.failed", "es-MX", "No se pudo preparar tu archivo oficial."],
    ["export.failed", "en", "Your official file could not be prepared."],
  ] as const)("translates %s in %s, never as the unknown fallback", (code, locale, expected) => {
    expect(notificationMessageKey(code)).not.toBe("notifications.inbox.unknown");
    expect(messages[locale][notificationMessageKey(code)]).toBe(expected);
  });

  const JOB = "00000000-0000-4000-8000-000000000057";
  const reference = (available: boolean) =>
    ({
      kind: "export_job",
      available,
      id: available ? JOB : null,
      code: null,
      is_voided: null,
    }) as const;

  it("links an available job to its page only for a user who can run exports", () => {
    expect(notificationDestination(reference(true), ["export.run"])).toEqual({
      to: "/regulatory/exports/$jobId",
      params: { jobId: JOB },
    });
    expect(notificationDestination(reference(true), ["incident.read"])).toBeUndefined();
  });

  it("gives no link when the job is unavailable (revoked authority or not the requester)", () => {
    expect(notificationDestination(reference(false), ["export.run"])).toBeUndefined();
  });
});
