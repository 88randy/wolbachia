import { unwrap } from "@wolbachia/api-client";
import type { operations } from "@wolbachia/api-client";
import { inventoryScopedOptions } from "../../inventory-read-context";
import { transferRouteScope } from "../transfer-route-scope";
import type { TransferScope } from "../transfer-query";

export const CHOICE_PAGE_SIZE = 25;
type LocationQuery = NonNullable<
  operations["transfers_preparation_locations_list"]["parameters"]["query"]
>;
type StockQuery = NonNullable<
  operations["transfers_preparation_stock_list"]["parameters"]["query"]
>;

export function preparationLocationOptions(scope: TransferScope, query: LocationQuery) {
  const options = inventoryScopedOptions(transferRouteScope(scope, "transfers", "new"), {
    key: ["transfers", "preparation-locations", query],
    queryFn: async ({ signal }) =>
      unwrap(
        await scope.client.GET("/api/v1/transfers/preparation-locations/", {
          params: { query },
          signal,
        }),
      ),
  });
  return { ...options, placeholderData: undefined };
}

export function preparationStockOptions(scope: TransferScope, query: StockQuery) {
  return inventoryScopedOptions(transferRouteScope(scope, "transfers", "new"), {
    key: ["transfers", "preparation-stock", query],
    queryFn: async ({ signal }) =>
      unwrap(
        await scope.client.GET("/api/v1/transfers/preparation-stock/", {
          params: { query },
          signal,
        }),
      ),
  });
}
