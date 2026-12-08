import { ApiError } from "@wolbachia/api-client";
import type { MessageKey } from "@wolbachia/i18n";
import { tableErrorKey } from "../../data-table/table-error";
import { InventoryRateLimit } from "../inventory-failure";

const DEFAULT_WAIT_SECONDS = 5;

export interface ScanFailure {
  key: MessageKey;
  /** Seconds the server asked to wait (a busy inventory); 0 when it did not. */
  seconds: number;
  /** When the same request may be sent again (it keeps its `client_uuid`, so it is safe). */
  retryAt: number;
  /** The scanned location is not one of this organization's: scan it again. */
  isLocation: boolean;
  /** A retry of the same request can succeed (busy, network, server): the others need a new scan. */
  isRetryable: boolean;
}

function busy(error: InventoryRateLimit): ScanFailure {
  const wait = error.retryAt > 0 ? Math.ceil((error.retryAt - Date.now()) / 1000) : 0;
  const seconds = wait > 0 ? wait : DEFAULT_WAIT_SECONDS;
  return {
    key: "stockScan.error.busy",
    seconds,
    retryAt: error.retryAt > 0 ? error.retryAt : Date.now() + seconds * 1000,
    isLocation: false,
    isRetryable: true,
  };
}

/**
 * Why a put-away or count request failed, as a catalog key. 429 (inventory busy) and network or
 * server errors can be retried with the same `client_uuid`; 404 is the location; 409 is a
 * `client_uuid` reused with other data. The API never sends text, only codes.
 */
export function scanFailure(error: unknown): ScanFailure {
  if (error instanceof InventoryRateLimit) return busy(error);
  const base = { seconds: 0, retryAt: 0, isLocation: false, isRetryable: false };
  if (error instanceof ApiError && error.status === 404)
    return { ...base, key: "stockScan.location.notFound", isLocation: true };
  if (error instanceof ApiError && error.status === 409)
    return { ...base, key: "stockScan.error.conflict" };
  const isRetryable = !(error instanceof ApiError) || error.status >= 500;
  return { ...base, key: tableErrorKey(error), isRetryable };
}
