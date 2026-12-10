import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ApiError, unwrap } from "@wolbachia/api-client";
import type { MessageKey } from "@wolbachia/i18n";
import type { TFunction } from "i18next";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useApiClient } from "../../api/ApiClientProvider";
import { useToast } from "../../ui/toast-context";
import { adminErrorKey, adminFieldErrorKey } from "./admin-error";
import type { Organization } from "./use-w-03";

const CURRENCY_KEYS: Readonly<Record<string, MessageKey>> = {
  invalid_currency: "orgAdmin.currency.invalid",
  invalid: "orgAdmin.currency.invalid",
  currency_unchanged: "orgAdmin.currency.unchanged",
};

function fieldCode(error: unknown, field: string): string | undefined {
  return error instanceof ApiError ? error.envelope?.fields?.[field]?.[0]?.code : undefined;
}

/** Field messages for the currency and the reason; anything else is a form-level message. */
function currencyErrors(error: unknown, t: TFunction) {
  const currency = fieldCode(error, "currency");
  const reason = fieldCode(error, "reason");
  return {
    currencyError: currency
      ? t(CURRENCY_KEYS[currency] ?? adminFieldErrorKey(currency))
      : undefined,
    reasonError: reason ? t(adminFieldErrorKey(reason)) : undefined,
    formError: error && !currency && !reason ? t(adminErrorKey(error)) : undefined,
  };
}

interface Values {
  currency: string;
  reason: string;
}

function useCurrencyMutation(organization: Organization, onDone: () => void) {
  const { t } = useTranslation();
  const client = useApiClient();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: async ({ currency, reason }: Values) =>
      unwrap(
        await client.POST("/api/v1/organization/currency/", {
          body: { expected_revision: organization.revision, currency, reason },
        }),
      ),
    onSuccess: () => {
      // /me (fuel forms, formatting) and the organization form both read the new currency.
      void queryClient.invalidateQueries();
      showToast({ message: t("orgAdmin.currency.saved"), tone: "success" });
      onDone();
    },
  });
}

/** A deliberate currency change (#462 S4): new ISO 4217 code plus a reason, on the latest revision. */
export function useCurrencyChange(organization: Organization, onDone: () => void) {
  const { t } = useTranslation();
  const [currency, setCurrency] = useState("");
  const [reason, setReason] = useState("");
  const change = useCurrencyMutation(organization, onDone);
  return {
    currency,
    reason,
    setCurrency: (value: string) => {
      setCurrency(value.toUpperCase());
    },
    setReason,
    isPending: change.isPending,
    ...currencyErrors(change.error, t),
    submit: () => {
      change.mutate({ currency: currency.trim(), reason: reason.trim() });
    },
  };
}
export type CurrencyChangeForm = ReturnType<typeof useCurrencyChange>;
