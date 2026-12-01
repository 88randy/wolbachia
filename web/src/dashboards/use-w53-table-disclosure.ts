import { useNavigate, useSearch } from "@tanstack/react-router";
import { applyPatch } from "../data-table/table-state";

/** Totals open the same exact per-block breakdown; the disclosure is bookmarkable. */
export function useW53TableDisclosure() {
  const isOpen = useSearch({ strict: false })["view"] === "table";
  const navigate = useNavigate();
  const toggle = () => {
    void navigate({
      to: "/dashboards/entomology",
      search: (previous) => applyPatch(previous, { view: isOpen ? undefined : "table" }),
      hash: "entomology-blocks",
    });
  };
  return { isOpen, toggle };
}
