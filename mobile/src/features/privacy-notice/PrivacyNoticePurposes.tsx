import { Check } from "lucide-react-native";
import { View } from "react-native";

import { useT } from "../../i18n/I18nProvider.tsx";
import { AppText } from "../../ui/AppText.tsx";
import { ChoiceButton } from "../../ui/ChoiceButton.tsx";

interface PrivacyNoticePurposesProps {
  readonly purposes: readonly string[];
  readonly given: ReadonlySet<string>;
  readonly onToggle: (code: string) => void;
}

/** Optional uses: separate choices that never keep the person from continuing. */
export function PrivacyNoticePurposes({ purposes, given, onToggle }: PrivacyNoticePurposesProps) {
  const t = useT();
  if (purposes.length === 0) return null;
  return (
    <View className="gap-3">
      <AppText variant="h2">{t("mobile.privacyNotice.optionalTitle")}</AppText>
      <AppText tone="secondary">{t("mobile.privacyNotice.optionalHint")}</AppText>
      {purposes.map((code) => (
        <ChoiceButton
          key={code}
          label={code}
          icon={Check}
          tone="neutral"
          isSelected={given.has(code)}
          onPress={() => {
            onToggle(code);
          }}
        />
      ))}
    </View>
  );
}
