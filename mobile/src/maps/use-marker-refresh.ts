import type { ViewAnnotationRef } from "@maplibre/maplibre-react-native";
import { useEffect, useRef } from "react";
import { useTheme } from "../theme/ThemeProvider.tsx";
import type { MapPoint } from "./map-types.ts";

/** Android snapshots annotations to bitmaps; equal-sized glyph/status changes need an explicit refresh. */
export function useMarkerRefresh(
  point: MapPoint,
  selection: { readonly isSelected: boolean; readonly hasLabel: boolean },
) {
  const annotation = useRef<ViewAnnotationRef>(null);
  const { theme } = useTheme();
  useEffect(() => {
    annotation.current?.refresh();
  }, [
    point.icon,
    point.actionIcon,
    point.statusLabel,
    point.label,
    point.tone,
    point.isNext,
    selection.isSelected,
    selection.hasLabel,
    theme,
  ]);
  return annotation;
}
