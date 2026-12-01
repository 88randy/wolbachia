import { spacing } from "@wolbachia/tokens";
import { useState } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import { useStyles } from "../theme/ThemeProvider.tsx";
import { AppScrollView } from "../ui/AppScrollView.tsx";
import { createMapSheetStyles, mapSheetContentStyle } from "./map-sheet-styles.ts";

interface Props {
  readonly height: number;
  readonly children: ReactNode;
  readonly footer?: ReactNode;
}

/** Keep quick actions outside the scroll viewport so every detent can reach them. */
export function MapSheetContent({ height, children, footer }: Props) {
  const styles = useStyles(createMapSheetStyles);
  const [footerHeight, setFooterHeight] = useState(spacing[6] + spacing[1]);
  const bodyHeight = height - (footer ? footerHeight : 0);
  return (
    <>
      <AppScrollView
        style={mapSheetContentStyle(bodyHeight)}
        contentContainerStyle={styles.content}
      >
        {children}
      </AppScrollView>
      {footer ? (
        <View
          onLayout={({ nativeEvent }) => {
            setFooterHeight(nativeEvent.layout.height);
          }}
        >
          {footer}
        </View>
      ) : null}
    </>
  );
}
