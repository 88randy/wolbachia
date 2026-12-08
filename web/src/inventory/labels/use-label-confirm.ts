import { useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@wolbachia/api-client";
import type { MessageKey } from "@wolbachia/i18n";
import { useState } from "react";
import { useApiClient } from "../../api/ApiClientProvider";
import { tableErrorKey } from "../../data-table/table-error";
import { invalidateInventory } from "../inventory-query";
import { unwrapScan, useGuardedCall } from "../scan-stock/use-guarded-call";

export type ConfirmState =
  | { status: "idle" | "busy" }
  | { status: "created" | "replay"; code: string }
  | { status: "failed"; key: MessageKey };

/** Why a scan could not confirm a label, as a catalog key (the API sends codes, never text). */
export function confirmFailureKey(error: unknown): MessageKey {
  if (!(error instanceof ApiError)) return tableErrorKey(error);
  const { status, code, envelope } = error;
  if (status === 409 && code === "label_not_printed") return "labelFlow.confirm.notPrinted";
  if (status === 409) return "labelFlow.confirm.conflict";
  if (status === 404) return "labelFlow.confirm.unknown";
  const isInvalid = envelope?.fields?.["code"]?.some((field) => field.code === "invalid_qr");
  return isInvalid === true ? "labelFlow.confirm.invalid" : tableErrorKey(error);
}

/**
 * Confirms a label by its scan: `201` the first time, `200` for a repeat (the first scan after a
 * print is the only one that counts). The server resolves the QR, so the text goes as read.
 */
export function useLabelConfirm(onConfirmed?: () => void) {
  const client = useApiClient();
  const call = useGuardedCall();
  const cache = useQueryClient();
  const [state, setState] = useState<ConfirmState>({ status: "idle" });
  const confirm = async (qr: string) => {
    setState({ status: "busy" });
    const body = {
      client_uuid: crypto.randomUUID(),
      code: qr,
      device_time: new Date().toISOString(),
    };
    const outcome = await call(async (signal) =>
      unwrapScan(await client.POST("/api/v1/labels/applications/", { body, signal })),
    );
    if (outcome === undefined) return;
    if (!outcome.ok) {
      setState({ status: "failed", key: confirmFailureKey(outcome.error) });
      return;
    }
    const { data, status } = outcome.value;
    setState({ status: status === 201 ? "created" : "replay", code: data.code });
    await invalidateInventory(cache);
    onConfirmed?.();
  };
  return { state, confirm };
}
export type LabelConfirm = ReturnType<typeof useLabelConfirm>;
