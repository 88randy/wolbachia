import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useT } from "../../i18n/I18nProvider.tsx";
import { AppText } from "../../ui/AppText.tsx";
import { CallAction } from "./CallAction.tsx";
import type { CallAvailability, DialOutcome } from "./domain.ts";

const MIN_BOTTOM_GAP = 16;

/** Locked or moving: only the emergency dialer, with side gutters; no capture or thread. */
export function LockedCallAction(props: {
  readonly availability: CallAvailability;
  readonly outcome: DialOutcome | null;
  readonly call: () => void;
}) {
  const t = useT();
  const insets = useSafeAreaInsets();
  return (
    <View
      className="gap-3 px-5 pt-4"
      style={{ paddingBottom: Math.max(insets.bottom, MIN_BOTTOM_GAP) + MIN_BOTTOM_GAP }}
    >
      <CallAction
        purpose="emergency"
        availability={props.availability}
        outcome={props.outcome}
        onCall={props.call}
      />
      <AppText variant="caption" tone="secondary" style={{ textAlign: "center" }}>
        {t("mobile.incidents.callFallback")}
      </AppText>
    </View>
  );
}
