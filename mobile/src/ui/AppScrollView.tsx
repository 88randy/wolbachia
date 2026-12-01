import { ScrollView } from "react-native";
import type { ScrollViewInstance, ScrollViewProps } from "react-native";
import type { Ref } from "react";

import { useTheme } from "../theme/ThemeProvider.tsx";

/** Native thin indicators, consistently visible while scrolling in both directions. */
export function AppScrollView({
  ref,
  ...props
}: ScrollViewProps & { readonly ref?: Ref<ScrollViewInstance> }) {
  const { scheme } = useTheme();
  return (
    <ScrollView
      {...props}
      ref={ref}
      showsVerticalScrollIndicator
      showsHorizontalScrollIndicator
      indicatorStyle={scheme === "dark" ? "white" : "black"}
    />
  );
}
