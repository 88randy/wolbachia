import { spacing } from "@wolbachia/tokens";
import { useMemo } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { CompactSheet } from "./map-sheet-state.ts";

/** Full-screen map: the sheet's full detent stops below the floating top row (status bar + row). */
export function useCompactSheet(isCompact: boolean): CompactSheet | undefined {
  const { top } = useSafeAreaInsets();
  return useMemo(
    () => (isCompact ? { topReserve: top + spacing[6] + spacing[2] } : undefined),
    [isCompact, top],
  );
}
