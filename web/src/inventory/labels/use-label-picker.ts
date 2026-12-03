import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { LABEL_KIND_SPECS, LABEL_MINT_PERMISSION, isPoolKind } from "../../labels/label-kinds";
import type { LabelKind, PoolKind } from "../../labels/label-kinds";
import { poolSource } from "../../labels/label-records";
import type { LabelSource } from "../../labels/label-records";
import { useCan } from "../../session/use-can";
import { useInventoryContext } from "../use-inventory-context";
import { labelItemsOptions } from "./label-query";
import { unusedLabelsOptions } from "./label-pool-query";
import { useNewLabels } from "./use-new-labels";

const SEARCH_DELAY_MS = 300;

/** Where the screen starts: a kind, and optionally the record a deep link asked for. */
export interface LabelPickerStart {
  kind: LabelKind;
  /** Human code of a record to tick as soon as it loads. */
  code?: string | undefined;
}

function useDebounced(value: string): string {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebounced(value);
    }, SEARCH_DELAY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [value]);
  return debounced;
}

/** The pool of a kind; non-pool kinds never enable the pool reads, so any value is inert. */
const poolKindOf = (kind: LabelKind): PoolKind => (isPoolKind(kind) ? kind : "ovitrap");

const idOf = (source: LabelSource) => source.row.id;
const codeOf = (source: LabelSource) => source.row.code;

/** Local filter for kinds whose endpoint has no search (paddles, motorcycles). */
function visibleSources(kind: LabelKind, loaded: readonly LabelSource[], search: string) {
  // While another kind loads, the query may still hold the previous kind's rows: never show them.
  const sources = loaded.filter((source) => source.kind === kind);
  if (kind !== "paddle" && kind !== "motorcycle") return sources;
  const needle = search.trim().toLowerCase();
  if (!needle) return sources;
  return sources.filter((source) => codeOf(source).toLowerCase().includes(needle));
}

/** Registered stickers not in use yet (people with the label permission only), by code. */
function useUnusedLabels(kind: LabelKind, isEnabled: boolean, search: string): LabelSource[] {
  const scope = useInventoryContext();
  const poolKind = poolKindOf(kind);
  const query = useQuery(unusedLabelsOptions(scope, poolKind, isEnabled));
  if (!isEnabled) return [];
  const needle = search.trim().toLowerCase();
  return (query.data ?? [])
    .filter((row) => !needle || row.code.toLowerCase().includes(needle))
    .map((row) => poolSource(poolKind, row));
}

/** Ticked records survive searches; the dialog prints exactly these. */
function useTicked(sources: readonly LabelSource[]) {
  const [selected, setSelected] = useState<readonly LabelSource[]>([]);
  const toggle = (source: LabelSource) => {
    setSelected((current) =>
      current.some((entry) => idOf(entry) === idOf(source))
        ? current.filter((entry) => idOf(entry) !== idOf(source))
        : [...current, source],
    );
  };
  const add = (added: readonly LabelSource[]) => {
    setSelected((current) => [
      ...current,
      ...added.filter((source) => !current.some((entry) => idOf(entry) === idOf(source))),
    ]);
  };
  const tickVisible = () => {
    add(sources);
  };
  const clear = () => {
    setSelected([]);
  };
  return { selected, toggle, add, tickVisible, clear };
}

/** The record a deep link asked for, ticked once when it arrives. */
function useDeepLinkTick(start: LabelPickerStart, add: (sources: readonly LabelSource[]) => void) {
  const scope = useInventoryContext();
  const [isDone, setDone] = useState(start.code === undefined);
  const query = useQuery({
    ...labelItemsOptions(scope, { kind: start.kind, search: "", code: start.code ?? "" }),
    enabled: !isDone,
  });
  const found = query.data?.sources;
  useEffect(() => {
    if (isDone || found === undefined) return;
    add(found);
    setDone(true);
  }, [isDone, found, add]);
}

/** The records of one kind: placed ones from the server, plus the unplaced stickers to mint. */
function useKindSources(kind: LabelKind, search: string, debounced: string) {
  const scope = useInventoryContext();
  const can = useCan();
  // Who may only register stickers sees the unused ones, not the placed records.
  const canReadPlaced = can(LABEL_KIND_SPECS[kind].permission);
  const placed = labelItemsOptions(scope, { kind, search: debounced.trim() });
  const query = useQuery({ ...placed, enabled: placed.enabled && canReadPlaced });
  const canMint = can(LABEL_MINT_PERMISSION) && isPoolKind(kind);
  const unused = useUnusedLabels(kind, canMint, search);
  const items = [...unused, ...visibleSources(kind, query.data?.sources ?? [], search)];
  return { query, items, canMint, canReadPlaced };
}

/** State of the W19 screen: kind, search and the ticked records. */
export function useLabelPicker(start: LabelPickerStart) {
  const [kind, setKind] = useState<LabelKind>(start.kind);
  const [search, setSearch] = useState(start.code ?? "");
  const sources = useKindSources(kind, search, useDebounced(search));
  const ticked = useTicked(sources.items);
  const newLabels = useNewLabels(poolKindOf(kind), ticked.add);
  useDeepLinkTick(start, ticked.add);
  const chooseKind = (next: LabelKind) => {
    setKind(next);
    setSearch("");
    ticked.clear();
  };
  const total = sources.query.data?.count ?? 0;
  return { kind, chooseKind, search, setSearch, total, newLabels, ...sources, ...ticked };
}
