import { Pressable, View } from "react-native";
import type { AccessibilityActionEvent, GestureResponderHandlers } from "react-native";
import { ChevronDown } from "lucide-react-native";
import { useT } from "../i18n/I18nProvider.tsx";
import { useStyles, useTheme } from "../theme/ThemeProvider.tsx";
import { adjacentSheetSnap } from "./map-sheet-state.ts";
import type { MapSheetSnap } from "./map-sheet-state.ts";
import { createMapSheetStyles } from "./map-sheet-styles.ts";

interface Props {
  readonly snap: MapSheetSnap;
  readonly onSnapChange: (snap: MapSheetSnap) => void;
  readonly panHandlers: GestureResponderHandlers;
}

export const SHEET_SNAP_KEYS = {
  peek: "mobile.map.sheetPeek",
  half: "mobile.map.sheetHalf",
  full: "mobile.map.sheetFull",
} as const;

/** Buttons and adjustable actions provide the same detents without requiring a drag. */
export function MapSheetHandle({ snap, onSnapChange, panHandlers }: Props) {
  const t = useT();
  const styles = useStyles(createMapSheetStyles);
  const { theme } = useTheme();
  const { handleProps, collapseProps } = sheetHandleProps({ snap, onSnapChange, t });
  return (
    <View style={styles.handleRow} {...panHandlers}>
      <Pressable style={styles.handle} {...handleProps}>
        <View style={styles.grip} accessible={false} />
      </Pressable>
      {snap !== "peek" ? (
        <Pressable style={styles.collapse} {...collapseProps}>
          <ChevronDown color={theme.color.text.primary} accessible={false} />
        </Pressable>
      ) : null}
    </View>
  );
}

function sheetHandleProps({
  snap,
  onSnapChange,
  t,
}: Pick<Props, "snap" | "onSnapChange"> & { readonly t: ReturnType<typeof useT> }) {
  const { expand, collapse, onAccessibilityAction } = sheetDetentActions({ snap, onSnapChange });
  return {
    handleProps: {
      accessibilityRole: "adjustable" as const,
      accessibilityLabel: t(
        snap === "full" ? "mobile.map.sheetCollapse" : "mobile.map.sheetExpand",
      ),
      accessibilityValue: { text: t(SHEET_SNAP_KEYS[snap]) },
      accessibilityActions: [{ name: "increment" }, { name: "decrement" }],
      onAccessibilityAction,
      onPress: snap === "full" ? collapse : expand,
    },
    collapseProps: {
      accessibilityRole: "button" as const,
      accessibilityLabel: t("mobile.map.sheetCollapse"),
      onPress: collapse,
    },
  };
}

function sheetDetentActions({ snap, onSnapChange }: Pick<Props, "snap" | "onSnapChange">) {
  const expand = () => {
    onSnapChange(adjacentSheetSnap(snap, "expand"));
  };
  const collapse = () => {
    onSnapChange(adjacentSheetSnap(snap, "collapse"));
  };
  const onAccessibilityAction = ({ nativeEvent }: AccessibilityActionEvent) => {
    if (nativeEvent.actionName === "decrement") collapse();
    else expand();
  };
  return { expand, collapse, onAccessibilityAction };
}
