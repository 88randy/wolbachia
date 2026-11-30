import type { MessageKey } from "@wolbachia/i18n";
import { View } from "react-native";
import { useT } from "../../i18n/I18nProvider.tsx";
import { AppText } from "../../ui/AppText.tsx";
import { SecondaryButton } from "../../ui/SecondaryButton.tsx";

/** Quiet text below the header; a local read failure offers a retry without covering the map. */
export function CalendarMapNotice({
  message,
  onRetry,
}: {
  readonly message: MessageKey;
  readonly onRetry?: () => void;
}) {
  const t = useT();
  return (
    <View className="gap-2 px-4 py-3" accessibilityLiveRegion="polite">
      <AppText variant="caption" tone="secondary">
        {t(message)}
      </AppText>
      {onRetry ? <SecondaryButton label={t("mobile.calendar.retry")} onPress={onRetry} /> : null}
    </View>
  );
}
