import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { unwrap } from "@wolbachia/api-client";
import { inventoryScopedOptions } from "../inventory-read-context";
import { useInventoryContext } from "../use-inventory-context";
export const PIECE_PAGE_SIZE = 10;
const UUID = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

function usePieceFilters() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [pieceId, setPieceId] = useState("");
  const [ordering, setOrdering] = useState("piece_id");
  const hasValidSearch = search === "" || UUID.test(search);
  const apply = (next: string) => {
    setPage(1);
    setPieceId(next);
  };
  const filter = () => {
    if (hasValidSearch) apply(search);
  };
  const clear = () => {
    setSearch("");
    apply("");
  };
  const sort = (next: string) => {
    setPage(1);
    setOrdering(next);
  };
  const state = { page, search, pieceId, ordering, hasValidSearch };
  return { ...state, ...{ setPage, setSearch, sort, filter, clear } };
}

/** Server-paged positive stock at one lot/location; saving rechecks reservations. */
export function usePiecePicker(lotId: string, locationId: string) {
  const scope = useInventoryContext();
  const filters = usePieceFilters();
  const { page, pieceId, ordering } = filters;
  const query = {
    lot: lotId,
    page,
    page_size: PIECE_PAGE_SIZE,
    ordering,
    ...(pieceId ? { piece_id: pieceId } : {}),
  };
  const options = inventoryScopedOptions(scope, {
    key: ["allocation", "pieces", locationId, query],
    queryFn: async ({ signal }) =>
      unwrap(
        await scope.client.GET("/api/v1/locations/{id}/stock/", {
          params: { path: { id: locationId }, query },
          signal,
        }),
      ),
  });
  const stock = useQuery({ ...options, enabled: options.enabled && locationId !== "" });
  return { ...filters, stock };
}
export type PiecePickerState = ReturnType<typeof usePiecePicker>;
