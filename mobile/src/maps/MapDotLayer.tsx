import { Layer } from "@maplibre/maplibre-react-native";
import { useTheme } from "../theme/ThemeProvider.tsx";

export function MapDotLayer({ source }: { readonly source: string }) {
  const { theme } = useTheme();
  return (
    <Layer
      id={`${source}-dots`}
      type="circle"
      source={source}
      paint={{
        "circle-radius": 5,
        "circle-color": ["get", "color"],
        "circle-stroke-color": theme.color.surface,
        "circle-stroke-width": 2,
      }}
    />
  );
}
