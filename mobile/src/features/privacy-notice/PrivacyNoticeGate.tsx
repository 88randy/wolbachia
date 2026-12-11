import { StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { Theme } from "@wolbachia/tokens";

import { useStyles } from "../../theme/ThemeProvider.tsx";
import { PrivacyNoticeScreen } from "./PrivacyNoticeScreen.tsx";
import { usePrivacyNotice } from "./use-privacy-notice.ts";

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    overlay: {
      position: "absolute",
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      backgroundColor: theme.color.background,
    },
  });

/** An opaque layer over the app (like the lock screen) while the current notice is pending. */
export function PrivacyNoticeGate({ isUnlocked }: { readonly isUnlocked: boolean }) {
  const styles = useStyles(createStyles);
  const gate = usePrivacyNotice(isUnlocked);
  if (!gate.isRequired || gate.notice === null) return null;
  return (
    <SafeAreaView style={styles.overlay} accessibilityViewIsModal>
      <PrivacyNoticeScreen
        notice={gate.notice}
        isBusy={gate.isBusy}
        hasFailed={gate.hasFailed}
        onAcknowledge={(given) => void gate.acknowledge(given)}
      />
    </SafeAreaView>
  );
}
