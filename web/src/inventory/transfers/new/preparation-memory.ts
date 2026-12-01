import { useContext, useState } from "react";
import type { Schemas } from "@wolbachia/api-client";
import { InventoryDraftMemory } from "../../use-inventory-draft";
import { useOrganizationTimeZone } from "../../../format/use-time-zone";
import { newFolio, newLine } from "./transfer-draft";
import type { StockChoice, TransferDraft } from "./transfer-draft";
export interface PreparationMemory {
  folio: string;
  draft: TransferDraft;
  choices: ReadonlyMap<string, StockChoice>;
  attempt?: Schemas["PrepareTransferRequest"];
  isCommitted?: boolean;
}
/** The enclosing inventory provider owns this memory by user and organization. */
export function usePreparationMemory() {
  const memory = useContext(InventoryDraftMemory);
  const timeZone = useOrganizationTimeZone();
  const [saved] = useState(() => {
    if (memory.preparation?.isCommitted) memory.preparation = undefined;
    const isRestored = Boolean(memory.preparation);
    memory.preparation ??= {
      folio: newFolio(timeZone),
      draft: { originId: "", destinationId: "", lines: [newLine()] },
      choices: new Map(),
    };
    return { memory: memory.preparation, isRestored };
  });
  return saved;
}
