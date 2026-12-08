import { StatusBar } from "expo-status-bar";
import { useTheme } from "../theme/ThemeProvider.tsx";

/** The one status bar once the app is up: light icons on the dark theme, dark icons on the light one. */
export function ThemedStatusBar() {
  const { scheme } = useTheme();
  return <StatusBar style={scheme === "dark" ? "light" : "dark"} />;
}
