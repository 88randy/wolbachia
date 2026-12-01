import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { TransferScope } from "../transfer-query";
import { CHOICE_PAGE_SIZE, preparationStockOptions } from "./preparation-query";

/** Bounded current action choices; availability remains advisory until dispatch. */
export function usePreparationStock(
  scope: TransferScope,
  route: { originId: string; destinationId: string },
) {
  const [filter, setFilter] = useState({ search: "", page: 1 });
  const options = preparationStockOptions(scope, {
    action: "create",
    origin: route.originId,
    destination: route.destinationId,
    ...filter,
    page_size: CHOICE_PAGE_SIZE,
  });
  const query = useQuery({
    ...options,
    placeholderData: undefined,
    enabled: options.enabled && route.originId !== "" && route.destinationId !== "",
  });
  return { query, filter, setFilter };
}
