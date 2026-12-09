// One import per weight: the package's main entry would bundle all 18 font files (6 MB).
import { SourceSans3_400Regular } from "@expo-google-fonts/source-sans-3/400Regular";
import { SourceSans3_600SemiBold } from "@expo-google-fonts/source-sans-3/600SemiBold";
import { SourceSans3_700Bold } from "@expo-google-fonts/source-sans-3/700Bold";
import { SourceSans3_800ExtraBold } from "@expo-google-fonts/source-sans-3/800ExtraBold";
import { JetBrainsMono_400Regular } from "@expo-google-fonts/jetbrains-mono/400Regular";
import { JetBrainsMono_600SemiBold } from "@expo-google-fonts/jetbrains-mono/600SemiBold";
import { useFonts } from "expo-font";
import { StatusBar } from "expo-status-bar";

import { AppShell } from "./AppShell.tsx";
import { BootScreen } from "./BootScreen.tsx";
import { PreferencesProvider } from "./PreferencesProvider.tsx";
import { ServicesContext } from "./services-context.ts";
import { ThemedStatusBar } from "./ThemedStatusBar.tsx";
import { useAppBoot } from "./use-app-boot.ts";

const FONTS = {
  SourceSans3_400Regular,
  SourceSans3_600SemiBold,
  SourceSans3_700Bold,
  SourceSans3_800ExtraBold,
  JetBrainsMono_400Regular,
  JetBrainsMono_600SemiBold,
};

/**
 * Loads bundled Source Sans 3/JetBrains Mono and opens the phone's database, then shows the app. Nothing here waits for the
 * network: the first screen appears as soon as local storage is ready.
 */
export function AppRoot() {
  const [areFontsLoaded, fontError] = useFonts(FONTS);
  const boot = useAppBoot();
  // A missing font only falls back to the system font; it never blocks the app.
  const isFontReady = areFontsLoaded || fontError !== null;
  if (boot.status === "failed" || boot.status === "loading" || !isFontReady)
    return (
      <>
        <StatusBar style="dark" />
        <BootScreen hasFailed={boot.status === "failed"} />
      </>
    );
  return (
    <ServicesContext.Provider value={boot.services}>
      <PreferencesProvider initial={boot.preferences}>
        <ThemedStatusBar />
        <AppShell />
      </PreferencesProvider>
    </ServicesContext.Provider>
  );
}
