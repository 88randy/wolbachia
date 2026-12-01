import type { StyleSpecification } from "@maplibre/maplibre-react-native";
import { Text, View } from "react-native";
import { useT } from "../i18n/I18nProvider.tsx";
import { useStyles } from "../theme/ThemeProvider.tsx";
import { MapCanvas } from "./MapCanvas.tsx";
import { createMapStyles } from "./map-styles.ts";
import type { MapDisplayProps } from "./map-display-types.ts";

/** Attribution and locate remain over the canvas; the point card never covers it. */
export function MapSurface(props: MapDisplayProps & { readonly mapStyle: StyleSpecification }) {
  const styles = useStyles(createMapStyles);
  const t = useT();
  return (
    <View style={styles.canvas}>
      <MapCanvas {...props} locateCenter={props.locate?.center} />
      <View style={[styles.attribution, { bottom: props.bottomPadding ?? 0 }]} pointerEvents="none">
        <Text style={styles.attributionText} maxFontSizeMultiplier={1.3}>
          {t("mobile.map.attribution")}
        </Text>
      </View>
    </View>
  );
}
