import { useEffect, useRef } from "react";
import type { useM06 } from "./use-m-06.ts";

/** Opening the map starts at peek: a point restored from an earlier visit is cleared once the day loads. */
export function useClearStaleSelection(model: ReturnType<typeof useM06>) {
  const isChecked = useRef(false);
  const { state, selected, clearSelection } = model;
  useEffect(() => {
    if (isChecked.current || state === null) return;
    isChecked.current = true;
    if (selected !== null) void clearSelection();
  }, [state, selected, clearSelection]);
}
