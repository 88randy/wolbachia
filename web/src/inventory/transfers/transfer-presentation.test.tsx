import { screen } from "@testing-library/react";
import { ApiError } from "@wolbachia/api-client";
import type { Schemas } from "@wolbachia/api-client";
import { messages } from "@wolbachia/i18n";
import { expect, test } from "vitest";
import { renderWithI18n } from "../../test/render-with-i18n";
import { TransferBlockers } from "./TransferBlockers";
import { TransferStatus } from "./TransferStatus";
import { TransferSourceVoidReason } from "./TransferSourceVoidReason";

test.each(["voided", "in_review"] as const)(
  "the %s lifecycle badge keeps the transfer's operational phase visible",
  async (lifecycle) => {
    await renderWithI18n(<TransferStatus state="dispatched" lifecycle={lifecycle} />);
    expect(screen.getByText(messages["es-MX"]["transfers.state.dispatched"])).toBeTruthy();
    const key =
      lifecycle === "voided" ? "transfers.lifecycle.voided" : "transfers.lifecycle.inReview";
    expect(screen.getByText(messages["es-MX"][key])).toBeTruthy();
  },
);

test.each([
  ["es-MX", "Custom duplicate", "Duplicado del almacén"],
  ["en", "Custom duplicate", "Custom duplicate"],
  ["en", null, "Duplicado del almacén"],
] as const)(
  "source void reasons use %s labels with a preserved note",
  async (language, english, expected) => {
    const source: Schemas["TransferSourceLifecycle"] = {
      source_event_id: "33700000-0000-4000-8000-000000000070",
      status: "accepted",
      code: "accepted",
      params: {},
      is_effective: false,
      is_voided: true,
      voided_at: "2026-11-30T12:00:00Z",
      void_reason_code: "custom_duplicate",
      void_reason_label_es: "Duplicado del almacén",
      void_reason_label_en: english,
      void_reason: "Synthetic additional note",
      voided_by_id: null,
      voided_by_label: "synthetic-reviewer",
    };
    await renderWithI18n(<TransferSourceVoidReason source={source} />, language);
    expect(screen.getByText(expected)).toBeTruthy();
    expect(screen.getByText(source.void_reason)).toBeTruthy();
  },
);

test.each(["es-MX", "en"] as const)(
  "dispatch stock blockers have actionable %s messages",
  async (language) => {
    const error = new ApiError(409, {
      code: "inventory_state_conflict",
      detail: "Synthetic dispatch conflict",
      blocked_by: ["transfer_insufficient_stock", "inventory_not_dispatchable"].map((reason) => ({
        reason,
        unblocked_by_role: "warehouse",
        link: "",
      })),
    });
    await renderWithI18n(<TransferBlockers error={error} />, language);
    expect(
      screen.getByText(messages[language]["inventory.blocker.transferInsufficientStock"], {
        exact: false,
      }),
    ).toBeTruthy();
    expect(
      screen.getByText(messages[language]["inventory.blocker.notDispatchable"], { exact: false }),
    ).toBeTruthy();
    expect(screen.queryByText(messages[language]["inventory.blocker.unknown"])).toBeNull();
  },
);
