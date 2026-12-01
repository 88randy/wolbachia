import { Layer } from "@maplibre/maplibre-react-native";
import type { CircleLayerSpecification } from "@maplibre/maplibre-react-native";
import type { Theme } from "@wolbachia/tokens";
import { useTheme } from "../theme/ThemeProvider.tsx";

const DOT_RADIUS = 7;
const MARK_RADIUS = 3;
const MARK_OFFSET = DOT_RADIUS + MARK_RADIUS;
const HALO_RADIUS = MARK_OFFSET + MARK_RADIUS;
const NEXT_HALO_RADIUS = HALO_RADIUS + MARK_RADIUS;
const SELECTED_HALO_RADIUS = NEXT_HALO_RADIUS + 2;
const DOT_STROKE_WIDTH = 2;
const NEXT_HALO_STROKE_WIDTH = 2;
const SELECTED_HALO_STROKE_WIDTH = 3;

const MARKS = [
  { name: "core", offset: [0, 0], statuses: ["inProgress"] },
  { name: "right", offset: [MARK_OFFSET, 0], statuses: ["sent", "rejected"] },
  { name: "left", offset: [-MARK_OFFSET, 0], statuses: ["rejected"] },
  { name: "top", offset: [0, -MARK_OFFSET], statuses: ["inReview"] },
  { name: "bottom", offset: [0, MARK_OFFSET], statuses: ["unknown"] },
] as const;

function dotPaint(surface: string): CircleLayerSpecification["paint"] {
  return {
    "circle-radius": DOT_RADIUS,
    "circle-color": ["case", ["==", ["get", "status"], "done"], ["get", "color"], surface],
    "circle-stroke-color": ["get", "color"],
    "circle-stroke-width": DOT_STROKE_WIDTH,
  };
}

function markPaint(offset: readonly [number, number]): CircleLayerSpecification["paint"] {
  return {
    "circle-radius": MARK_RADIUS,
    "circle-color": ["get", "color"],
    "circle-translate": [...offset],
    "circle-translate-anchor": "viewport",
  };
}

function haloPaint(theme: Theme): CircleLayerSpecification["paint"] {
  return {
    "circle-radius": [
      "case",
      ["get", "isSelected"],
      SELECTED_HALO_RADIUS,
      ["get", "isNext"],
      NEXT_HALO_RADIUS,
      HALO_RADIUS,
    ],
    "circle-color": theme.color.surface,
    "circle-stroke-color": theme.color.action,
    "circle-stroke-width": [
      "case",
      ["get", "isSelected"],
      SELECTED_HALO_STROKE_WIDTH,
      ["get", "isNext"],
      NEXT_HALO_STROKE_WIDTH,
      0,
    ],
  };
}

/** Rings, a bullseye, a solid disk and directional dots keep overview states distinct without color. */
export function MapDotLayer({ source }: { readonly source: string }) {
  const { theme } = useTheme();
  return (
    <>
      <Layer id={`${source}-halo`} type="circle" source={source} paint={haloPaint(theme)} />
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
