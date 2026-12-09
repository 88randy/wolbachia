import { useQueries } from "@tanstack/react-query";
import { ApiError, unwrap } from "@wolbachia/api-client";
import type { Schemas } from "@wolbachia/api-client";
import { inventoryScopedOptions } from "../inventory-read-context";
import { receptionLotOf } from "./reception-conditions";
import type { Transfer, TransferScope } from "./transfer-query";

type Line = Schemas["TransferLine"];

function lotOptions(scope: TransferScope, line: Line) {
  return inventoryScopedOptions(scope, {
    key: ["inventory", "reception-lot", line.lot_id],
    queryFn: async ({ signal }) => {
      try {
        const page = unwrap(
          await scope.client.GET("/api/v1/lots/", {
            params: { query: { code: line.lot_code } },
            signal,
          }),
        );
        return page.results.find((lot) => lot.id === line.lot_id) ?? null;
      } catch (error) {
        if (error instanceof ApiError && [403, 404].includes(error.status)) return null;
        throw error;
      }
    },
  });
}

/** One row per distinct lot of the manifest; only biological lots (or unreadable ones) need readings. */
export function useReceptionLots(scope: TransferScope, transfer: Transfer) {
  const lines = [...new Map(transfer.lines.map((line) => [line.lot_id, line])).values()];
  const results = useQueries({ queries: lines.map((line) => lotOptions(scope, line)) });
  const lots = lines.flatMap((line, index) => {
    const lot = receptionLotOf(line, results[index]?.data ?? null);
    return lot ? [lot] : [];
  });
  return { lots, isLoading: results.some((r) => r.isPending) };
}
