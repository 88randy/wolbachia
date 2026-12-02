import { useEffect, useRef } from "react";
import type { useM06 } from "./use-m-06.ts";

/**
 * Opening the map starts at peek: the point restored from an earlier visit is cleared once the
 * day loads, and the map is handed `null` instead of it from that very first render. Handing it
 * to the sheet opened the point and then, when the clear landed, collapsed whatever the courier
 * had opened in between.
 */
export function useClearStaleSelection(model: ReturnType<typeof useM06>): string | null {
  const { state, selected, clearSelection } = model;
  const selectedId = selected?.task.id ?? null;
  // undefined until the day loads; then the id that was restored (or null), until it is cleared.
  const stale = useRef<string | null | undefined>(undefined);
  const isClearing = useRef(false);
  if (state !== null && stale.current === undefined) stale.current = selectedId;
  useEffect(() => {
    if (stale.current !== null && stale.current !== undefined && !isClearing.current) {
      isClearing.current = true;
      void clearSelection();
    }
  }, [state, clearSelection]);
  useEffect(() => {
    // The clear landed: the same point can be picked again on purpose.
    if (selectedId === null && stale.current !== undefined) stale.current = null;
  }, [selectedId]);
  return stale.current !== null && stale.current === selectedId ? null : selectedId;
}
