import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useLabScope } from "../use-lab-scope";
import { eligibleFacetsOptions, eligibleOptions } from "./pcr-api";
import type { PcrSample } from "./pcr-api";
import type { PcrWizard } from "./use-pcr-wizard";

/** Step 2 state: server-filtered eligible samples and the selection kept across filters. */
function useSampleFilters() {
  const [quadrant, setQuadrant] = useState("");
  const [week, setWeek] = useState("");
  const [search, setSearch] = useState("");
  return { quadrant, setQuadrant, week, setWeek, search, setSearch };
}

export function useSampleChoice(wizard: PcrWizard) {
  const scope = useLabScope();
  const filters = useSampleFilters();
  const { quadrant, week, search } = filters;
  const facets = useQuery(eligibleFacetsOptions(scope));
  const rows = useQuery(eligibleOptions(scope, { quadrant, epiWeek: week, search, page: 1 }));
  const visible = rows.data?.results ?? [];
  return {
    filters,
    facets: facets.data,
    visible,
    isFetching: rows.isFetching,
    ...selection(wizard, visible),
  };
}

/** The chosen samples live in the wizard draft, so Back and filter changes keep them. */
function selection(wizard: PcrWizard, visible: readonly PcrSample[]) {
  const selected = wizard.draft.selected;
  const select = (next: Map<string, PcrSample>) => {
    wizard.update({ selected: next });
  };
  return {
    selected,
    allOn: visible.length > 0 && visible.every((row) => selected.has(row.id)),
    toggle: (row: PcrSample) => {
      const next = new Map(selected);
      if (next.has(row.id)) next.delete(row.id);
      else next.set(row.id, row);
      select(next);
    },
    togglePage: (on: boolean) => {
      const next = new Map(selected);
      for (const row of visible) {
        if (on) next.set(row.id, row);
        else next.delete(row.id);
      }
      select(next);
    },
    clear: () => {
      select(new Map());
    },
  };
}

export type SampleChoice = ReturnType<typeof useSampleChoice>;
