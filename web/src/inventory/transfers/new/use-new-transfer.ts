import { useEffect, useRef, useState } from "react";
import { ApiError } from "@wolbachia/api-client";
import { useInventoryContext } from "../../use-inventory-context";
import { choiceKey, draftBlockers, newLine, withChoice } from "./transfer-draft";
import type { DraftLine, StockChoice, TransferDraft } from "./transfer-draft";
import { usePreparationStock } from "./use-preparation-stock";
import { usePrepareTransfer } from "./use-prepare-transfer";
import { usePreparationMemory } from "./preparation-memory";
import type { PreparationMemory } from "./preparation-memory";

/** `live` lets rapid scans see each other before React renders between them. */
function useDraft(memory: PreparationMemory) {
  const [draft, setDraft] = useState<TransferDraft>(memory.draft);
  const [selected, setSelected] = useState<ReadonlyMap<string, StockChoice>>(memory.choices);
  const live = useRef(draft);
  live.current = draft;
  useEffect(() => {
    memory.draft = draft;
    memory.choices = selected;
  }, [memory, draft, selected]);
  const setRoute = (route: Partial<TransferDraft>) => {
    setSelected(new Map());
    setDraft((current) => ({ ...current, ...route, lines: [newLine()] }));
  };
  const setLine = (key: string, next: Partial<DraftLine>) => {
    setDraft((current) => ({
      ...current,
      lines: current.lines.map((line) => (line.key === key ? { ...line, ...next } : line)),
    }));
  };
  const addChoice = (choice: StockChoice) => {
    const next = withChoice(live.current, choice);
    if (next === undefined) return false;
    live.current = next;
    setDraft(next);
    setSelected((all) => new Map(all).set(choiceKey(choice), choice));
    return true;
  };
  return { draft, setDraft, selected, setRoute, setLine, addChoice };
}

/** Scope changes remount this model; server choices never hydrate a different action context. */
export function useNewTransfer() {
  const scope = useInventoryContext();
  const { memory, isRestored } = usePreparationMemory();
  const draft = useDraft(memory);
  const stock = usePreparationStock(scope, draft.draft);
  const current = new Map(draft.selected);
  for (const choice of stock.query.data?.results ?? []) current.set(choiceKey(choice), choice);
  const model = { ...draft, stock, choices: current };
  const blockers = draftBlockers(draft.draft, current);
  const write = usePrepareTransfer(
    scope,
    { draft: draft.draft, choices: current, blockers },
    memory,
  );
  usePreparationDenial(draft, write, stock);
  const hasRoute = Boolean(draft.draft.originId && draft.draft.destinationId);
  const needsAuthorization = isRestored && hasRoute && !stock.query.isSuccess;
  return { ...model, ...write, blockers, needsAuthorization, ...draftActions(draft) };
}
function usePreparationDenial(
  draft: ReturnType<typeof useDraft>,
  write: ReturnType<typeof usePrepareTransfer>,
  stock: ReturnType<typeof usePreparationStock>,
) {
  const { setRoute } = draft;
  const { retire } = write;
  const { error } = stock.query;
  const isFirstPage = stock.filter.page === 1;
  useEffect(() => {
    if (!(error instanceof ApiError)) return;
    if (error.status !== 403 && !(error.status === 404 && isFirstPage)) return;
    retire();
    setRoute({ originId: "", destinationId: "" });
  }, [error, isFirstPage, setRoute, retire]);
}
function draftActions(draft: ReturnType<typeof useDraft>) {
  return {
    setOrigin: (originId: string) => {
      draft.setRoute({ originId });
    },
    setDestination: (destinationId: string) => {
      draft.setRoute({ destinationId });
    },
    removeLine: (key: string) => {
      draft.setDraft((current) => ({
        ...current,
        lines: current.lines.filter((line) => line.key !== key),
      }));
    },
  };
}
export type NewTransfer = ReturnType<typeof useNewTransfer>;
