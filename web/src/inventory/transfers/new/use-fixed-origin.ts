import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useInventoryContext } from "../../use-inventory-context";
import { preparationLocationOptions } from "./preparation-query";
import type { NewTransfer } from "./use-new-transfer";

/**
 * The origin is fixed by context when the operator's authorization allows exactly one place to
 * send from (the warehouse they work at): it is chosen for them and shown read-only. With
 * several, the person picks, as before. Assumption: the authorized places are the context; the
 * API lists no center per place.
 */
export function useFixedOrigin(form: NewTransfer) {
  const scope = useInventoryContext();
  const { data } = useQuery(preparationLocationOptions(scope, { action: "create", page_size: 2 }));
  const only = data?.count === 1 ? data.results[0] : undefined;
  const { draft, isBusy, isFrozen, setOrigin } = form;
  useEffect(() => {
    if (only && draft.originId === "" && !isBusy && !isFrozen) setOrigin(only.id);
  }, [only, draft.originId, isBusy, isFrozen, setOrigin]);
  return only && draft.originId === only.id ? only : undefined;
}
