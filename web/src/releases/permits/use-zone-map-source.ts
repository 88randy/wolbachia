import { readMapSource } from "../../quadrants/geography/map-source";

/** The configured tile source, and whether this browser can run the map (WebGL2). */
export function useZoneMapSource() {
  const source = readMapSource({
    VITE_MAP_TILES_URL: import.meta.env["VITE_MAP_TILES_URL"],
    VITE_MAP_ATTRIBUTION: import.meta.env["VITE_MAP_ATTRIBUTION"],
  });
  return { source, canDraw: source !== null && typeof WebGL2RenderingContext !== "undefined" };
}
