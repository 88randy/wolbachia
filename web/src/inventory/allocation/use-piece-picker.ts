import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { unwrap } from "@wolbachia/api-client";
import { inventoryScopedOptions } from "../inventory-read-context";
import { useInventoryContext } from "../use-inventory-context";
export const PIECE_PAGE_SIZE = 10;

function usePieceFilters() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [pieceCode, setPieceCode] = useState("");
  const [ordering, setOrdering] = useState("piece__code");
  // The code of the piece chosen in this picker, so the selection keeps a human label.
  const [chosenCode, setChosenCode] = useState("");
  const apply = (next: string) => {
    setPage(1);
    setPieceCode(next);
  };
  const filter = () => {
    apply(search);
  };
  const clear = () => {
    setSearch("");
    apply("");
  };
  const sort = (next: string) => {
    setPage(1);
    setOrdering(next);
  };
  const state = { page, search, pieceCode, ordering, chosenCode };
  return { ...state, ...{ setPage, setSearch, sort, filter, clear, setChosenCode } };
}

/** Server-paged positive stock at one lot/location, searched by piece-code prefix; saving rechecks reservations. */
export function usePiecePicker(lotId: string, locationId: string) {
  const scope = useInventoryContext();
  const filters = usePieceFilters();
  const { page, pieceCode, ordering } = filters;
  const query = {
    lot: lotId,
    page,
    page_size: PIECE_PAGE_SIZE,
    ordering,
    ...(pieceCode ? { piece_code: pieceCode } : {}),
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
