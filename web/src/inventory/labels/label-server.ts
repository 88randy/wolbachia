import { ApiError, isErrorEnvelope, unwrap } from "@wolbachia/api-client";
import type { ApiClient, ErrorEnvelope, Schemas } from "@wolbachia/api-client";
import { inventoryScopedOptions } from "../inventory-read-context";
import type { InventoryScope } from "../inventory-query";

export type LabelReceipt = Schemas["LabelPrintReceipt"];
export type ReprintReason = Schemas["CatalogItem"];

/** Most labels one lot request may make (the backend refuses more). */
export const MAX_LOT_LABELS = 200;
const HISTORY_PAGE_SIZE = 50;
const CATALOG_PAGE_SIZE = 200;

export interface LotLabelRequest {
  id: string;
  quantity: number;
  paper: "label" | "letter";
  /** Required by the server when the lot already has a printed label. */
  reason?: { code: string; text: string };
}

async function envelopeOf(error: unknown): Promise<ErrorEnvelope | undefined> {
  if (isErrorEnvelope(error)) return error;
  if (!(error instanceof Blob)) return undefined;
  try {
    const parsed: unknown = JSON.parse(await error.text());
    return isErrorEnvelope(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The server label PDF of one lot. Asking for it is what records the print (an immutable
 * receipt), so it is the only way a lot becomes "printed". A failure carries the error envelope
 * even though the body arrives as a blob.
 */
export async function fetchLotLabelPdf(
  client: ApiClient,
  request: LotLabelRequest,
  signal: AbortSignal,
): Promise<Blob> {
  const { reason } = request;
  const query = {
    quantity: request.quantity,
    paper: request.paper,
    ...(reason ? { reason: reason.code } : {}),
    ...(reason?.text ? { reason_text: reason.text } : {}),
  };
  const { data, error, response } = await client.GET("/api/v1/lots/{id}/labels/", {
    params: { path: { id: request.id }, query },
    parseAs: "blob",
    signal,
  });
  if (!response.ok) throw new ApiError(response.status, await envelopeOf(error ?? data));
  return data ?? new Blob();
}

/** Hands the file to the browser as a download (a blob URL, revoked right after). */
export function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 0);
}

/** The active reasons of the organization's reprint catalog, every page, in API order. */
export function reprintReasonsOptions(scope: InventoryScope) {
  return inventoryScopedOptions(scope, {
    key: ["inventory", "label-reprint-reasons"],
    queryFn: async ({ signal }) => {
      const items: ReprintReason[] = [];
      for (let page = 1, hasNext = true; hasNext; page += 1) {
        const result = unwrap(
          await scope.client.GET("/api/v1/catalogs/{catalog_slug}/items/", {
            params: {
              path: { catalog_slug: "label-reprint-reason" },
              query: { page, page_size: CATALOG_PAGE_SIZE },
            },
            signal,
          }),
        );
        items.push(...result.results);
        hasNext = result.next !== null;
      }
      return items;
    },
  });
}

/** Every print of one lot (who, when, how many, why), straight from the immutable receipts. */
export function lotPrintsOptions(scope: InventoryScope, lotId: string) {
  return inventoryScopedOptions(scope, {
    key: ["inventory", "label-prints", lotId],
    queryFn: async ({ signal }) =>
      unwrap(
        await scope.client.GET("/api/v1/lots/{id}/label-prints/", {
          params: { path: { id: lotId }, query: { page_size: HISTORY_PAGE_SIZE } },
          signal,
        }),
      ),
  });
}
