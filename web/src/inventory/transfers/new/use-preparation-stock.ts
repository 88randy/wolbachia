import { useQuery } from "@tanstack/react-query";
import type { TransferScope } from "../transfer-query";
import { CHOICE_PAGE_SIZE, preparationStockOptions } from "./preparation-query";
import { usePreparationFilter } from "./use-preparation-filter";

/** Bounded current action choices; availability remains advisory until dispatch. */
export function usePreparationStock(
  scope: TransferScope,
  route: { originId: string; destinationId: string },
) {
  const controls = usePreparationFilter(JSON.stringify([route.originId, route.destinationId]));
  const options = preparationStockOptions(scope, {
    action: "create",
    origin: route.originId,
    destination: route.destinationId,
    ...controls.filter,
    page_size: CHOICE_PAGE_SIZE,
  });
  const query = useQuery({
    ...options,
    placeholderData: undefined,
    enabled: options.enabled && route.originId !== "" && route.destinationId !== "",
  });
  return { query, ...controls };
}
