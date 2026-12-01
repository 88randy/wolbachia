import { useEffect, useRef } from "react";
import type { ScrollViewInstance } from "react-native";

/** Ref for a scroll view that jumps back to the top whenever `key` changes (a wizard changes page). */
export function useScrollReset(key: string | undefined) {
  const scroll = useRef<ScrollViewInstance>(null);
  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [key]);
  return scroll;
}
