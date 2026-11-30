import { Layer } from "@maplibre/maplibre-react-native";
import type { CircleLayerSpecification } from "@maplibre/maplibre-react-native";
import { useTheme } from "../theme/ThemeProvider.tsx";

const MARKS = [
  { name: "core", offset: [0, 0], statuses: ["inProgress"] },
  { name: "right", offset: [7, 0], statuses: ["sent", "rejected"] },
  { name: "left", offset: [-7, 0], statuses: ["rejected"] },
  { name: "top", offset: [0, -7], statuses: ["inReview"] },
  { name: "bottom", offset: [0, 7], statuses: ["unknown"] },
] as const;

function dotPaint(surface: string): CircleLayerSpecification["paint"] {
  return {
    "circle-radius": 5,
    "circle-color": ["case", ["==", ["get", "status"], "done"], ["get", "color"], surface],
    "circle-stroke-color": ["get", "color"],
    "circle-stroke-width": 2,
  };
}

function markPaint(offset: readonly [number, number]): CircleLayerSpecification["paint"] {
  return {
    "circle-radius": 2,
    "circle-color": ["get", "color"],
    "circle-translate": [...offset],
    "circle-translate-anchor": "viewport",
  };
}

/** Rings, a bullseye, a solid disk and directional dots keep overview states distinct without color. */
export function MapDotLayer({ source }: { readonly source: string }) {
  const { theme } = useTheme();
  return (
    <>
      <Layer
        id={`${source}-halo`}
        type="circle"
        source={source}
        paint={{ "circle-radius": 8, "circle-color": theme.color.surface }}
      />
      <Layer
        id={`${source}-dots`}
        type="circle"
        source={source}
        paint={dotPaint(theme.color.surface)}
      />
      {MARKS.map(({ name, offset, statuses }) => (
        <Layer
          key={name}
          id={`${source}-${name}`}
          type="circle"
          source={source}
          filter={["in", ["get", "status"], ["literal", [...statuses]]]}
          paint={markPaint(offset)}
        />
      ))}
    </>
  );
}
