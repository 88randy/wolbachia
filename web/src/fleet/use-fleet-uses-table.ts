import { useNavigate, useSearch } from "@tanstack/react-router";
import { applyPatch, readTableState } from "../data-table/table-state";
import { buildTableController } from "../data-table/table-controller";
import type { SearchPatch } from "../data-table/table-types";
import { USES_PREFIX, USES_TABLE } from "./fleet-uses-query";

/** The use history owns only its `use_` parameters; the other tabs keep their URL state. */
export function useFleetUsesTable() {
  const search = useSearch({ strict: false });
  const navigate = useNavigate();
  const local = Object.fromEntries(
    Object.entries(search)
      .filter(([key]) => key.startsWith(USES_PREFIX))
      .map(([key, value]) => [key.slice(USES_PREFIX.length), value]),
  );
  const go = (patch: SearchPatch) => {
    const namespaced = Object.fromEntries(
      Object.entries(patch).map(([key, value]) => [USES_PREFIX + key, value]),
    );
    void navigate({ to: ".", search: (previous) => applyPatch(previous, namespaced) });
  };
  return buildTableController(USES_TABLE, readTableState(local, USES_TABLE), go);
}
