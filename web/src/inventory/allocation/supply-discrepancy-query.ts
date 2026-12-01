import { unwrap } from "@wolbachia/api-client";
import { inventoryScopedOptions } from "../inventory-read-context";
import { transferRouteScope } from "../transfers/transfer-route-scope";
import type { AllocationScope } from "./allocation-query";

/** Supply and transfer discrepancies have distinct models; human codes select the exact source. */
export function supplyDiscrepancyOptions(scope: AllocationScope, code: string) {
  return inventoryScopedOptions(transferRouteScope(scope, "discrepancies", code), {
    key: ["allocation", "discrepancy", code],
    queryFn: async ({ signal }) => {
      const page = unwrap(
        await scope.client.GET("/api/v1/supply-discrepancies/", {
          params: { query: { code, page_size: 1 } },
          signal,
        }),
      );
      const row = page.results.find((record) => record.code === code);
      if (!row) return null;
      return unwrap(
        await scope.client.GET("/api/v1/supply-discrepancies/{id}/", {
          params: { path: { id: row.id } },
          signal,
        }),
      );
    },
  });
}
