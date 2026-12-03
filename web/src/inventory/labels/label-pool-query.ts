import { unwrap } from "@wolbachia/api-client";
import type { Schemas } from "@wolbachia/api-client";
import type { PoolKind } from "../../labels/label-kinds";
import { inventoryScopedOptions } from "../inventory-read-context";
import type { InventoryScope } from "../inventory-query";

/** Part of the key of the pool reads; writers invalidate by it. */
export const LABEL_POOL_KEY = "label-pool";

export type PoolLabel = Schemas["OvitrapLabel"] | Schemas["BagLabel"];

/** Stickers registered but not in use yet (ovitrap not placed, bag not used): they can be reprinted. */
export function unusedLabelsOptions(scope: InventoryScope, kind: PoolKind, isEnabled: boolean) {
  const options = inventoryScopedOptions(scope, {
    key: ["inventory", "labels", LABEL_POOL_KEY, kind],
    queryFn: async ({ signal }): Promise<PoolLabel[]> =>
      kind === "bag"
        ? unwrap(await scope.client.GET("/api/v1/bag-labels/unused/", { signal })).labels
        : unwrap(await scope.client.GET("/api/v1/ovitrap-labels/unplaced/", { signal })).labels,
  });
  return { ...options, enabled: options.enabled && isEnabled };
}

/** Registers `count` new stickers (code and QR identity are made by the server). */
export async function mintLabels(
  scope: InventoryScope,
  { kind, count }: { kind: PoolKind; count: number },
  signal: AbortSignal,
): Promise<PoolLabel[]> {
  const body =
    kind === "bag"
      ? unwrap(await scope.client.POST("/api/v1/bag-labels/", { body: { count }, signal }))
      : unwrap(await scope.client.POST("/api/v1/ovitrap-labels/", { body: { count }, signal }));
  return body.labels;
}
