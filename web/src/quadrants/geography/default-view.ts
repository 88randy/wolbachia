import { useMemo } from "react";
import type { Me } from "../../session/me";
import { useMe } from "../../session/use-me";

export interface CenterView {
  longitude: number;
  latitude: number;
  zoom: number;
}

/** Nothing can place the map (no view, quadrant or extract yet): the whole world. */
export const WORLD_VIEW: CenterView = { longitude: 0, latitude: 0, zoom: 1 };

/** Where an empty map opens (#462): the organization's or center's view from `/me/`. */
export function defaultMapView(mapView: Me["map_view"]): CenterView {
  if (!mapView) return WORLD_VIEW;
  return { longitude: mapView.longitude, latitude: mapView.latitude, zoom: mapView.zoom };
}

export function useDefaultMapView(): CenterView {
  const mapView = useMe().map_view;
  return useMemo(() => defaultMapView(mapView), [mapView]);
}
