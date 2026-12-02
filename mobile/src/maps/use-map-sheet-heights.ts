import { useMemo } from "react";
import { PixelRatio } from "react-native";
import { useTheme } from "../theme/ThemeProvider.tsx";
import { mapSheetHeights } from "./map-sheet-state.ts";
import type { CompactSheet } from "./map-sheet-state.ts";

/** The sheet's detent heights at the user's text size; the camera reads them too. */
export function useMapSheetHeights(availableHeight: number, compact: CompactSheet | undefined) {
  const { textScale } = useTheme();
  const effectiveScale = Math.max(1, PixelRatio.getFontScale()) * textScale;
  return useMemo(
    () => mapSheetHeights(availableHeight, effectiveScale, compact),
    [availableHeight, effectiveScale, compact],
  );
}
