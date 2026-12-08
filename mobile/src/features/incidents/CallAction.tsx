import { Phone, PhoneCall } from "lucide-react-native";
import { View } from "react-native";
import type { MessageKey } from "@wolbachia/i18n";
import { useT } from "../../i18n/I18nProvider.tsx";
import { InfoNotice } from "../../ui/InfoNotice.tsx";
import { PrimaryButton } from "../../ui/PrimaryButton.tsx";
import { SecondaryButton } from "../../ui/SecondaryButton.tsx";
import type { CallAvailability, CallPurpose, DialOutcome } from "./domain.ts";

const LABELS: Readonly<Record<CallPurpose, MessageKey>> = {
  emergency: "mobile.incidents.callEmergency",
  work: "mobile.incidents.callWorkContact",
};
const REASONS: Readonly<Record<CallPurpose, Record<"missing" | "locked", MessageKey>>> = {
  emergency: {
    missing: "mobile.incidents.emergencyMissing",
    locked: "mobile.incidents.emergencyMissing",
  },
  work: { missing: "mobile.incidents.workMissing", locked: "mobile.incidents.workLocked" },
};
export const OUTCOMES: Readonly<Record<DialOutcome, MessageKey>> = {
  opened: "mobile.incidents.dialerOpened",
  unavailable: "mobile.incidents.dialerUnavailable",
  missing: "mobile.incidents.dialerUnavailable",
  locked: "mobile.incidents.workLocked",
};

/** One typed call: disabled with its reason when unavailable; a dialer outcome is never a dispatch. */
export function CallAction(props: {
  readonly purpose: CallPurpose;
  readonly availability: CallAvailability;
  readonly outcome: DialOutcome | null;
  readonly onCall: () => void;
}) {
  const t = useT();
  const button = {
    label: t(LABELS[props.purpose]),
    disabled: props.availability !== "available",
    onPress: props.onCall,
  };
  return (
    <View className="gap-2">
      {props.purpose === "emergency" ? (
        <PrimaryButton tone="danger" icon={PhoneCall} {...button} />
      ) : (
        <SecondaryButton icon={Phone} {...button} />
      )}
      {props.availability === "available" ? null : (
        <InfoNotice tone="warning" message={t(REASONS[props.purpose][props.availability])} />
      )}
      {props.outcome ? <InfoNotice tone="info" message={t(OUTCOMES[props.outcome])} /> : null}
    </View>
  );
}
