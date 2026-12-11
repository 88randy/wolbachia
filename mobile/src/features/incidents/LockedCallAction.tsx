import { PhoneCall } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { MessageKey } from "@wolbachia/i18n";

import { useT } from "../../i18n/I18nProvider.tsx";
import { AppText } from "../../ui/AppText.tsx";
import { PrimaryButton } from "../../ui/PrimaryButton.tsx";
import { OUTCOMES } from "./CallAction.tsx";
import type { CallAvailability, DialOutcome } from "./domain.ts";

const styles = StyleSheet.create({ center: { textAlign: "center" } });

const MIN_BOTTOM_GAP = 16;

/** The one short line under the button: a dial outcome, else why it is off, else the 911 reminder. */
function captionKey(availability: CallAvailability, outcome: DialOutcome | null): MessageKey {
  if (outcome) return OUTCOMES[outcome];
  return availability === "available"
    ? "mobile.incidents.callFallback"
    : "mobile.incidents.emergencyMissingShort";
}

/**
 * Locked, login or moving: only the emergency dialer, compact (one button, one line) so the form
 * above keeps the screen. The long guidance lives on the capture screens, not here.
 */
export function LockedCallAction(props: {
  readonly availability: CallAvailability;
  readonly outcome: DialOutcome | null;
  readonly call: () => void;
}) {
  const t = useT();
  const insets = useSafeAreaInsets();
  return (
    <View
      className="gap-1 px-5 pt-2"
      style={{ paddingBottom: Math.max(insets.bottom, MIN_BOTTOM_GAP) }}
    >
      <PrimaryButton
        tone="danger"
        icon={PhoneCall}
        label={t("mobile.incidents.callEmergency")}
        disabled={props.availability !== "available"}
        onPress={props.call}
      />
      <AppText variant="caption" tone="secondary" style={styles.center}>
        {t(captionKey(props.availability, props.outcome))}
      </AppText>
    </View>
  );
}
