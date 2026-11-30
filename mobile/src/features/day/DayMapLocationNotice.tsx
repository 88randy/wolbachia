import { View } from "react-native";
import { useT } from "../../i18n/I18nProvider.tsx";
import { AppText } from "../../ui/AppText.tsx";
import type { locationMessage } from "./location-presentation.ts";

/** Location feedback leaves the map and its actions usable, including without a fix. */
export function DayMapLocationNotice({
  notice,
}: {
  readonly notice: ReturnType<typeof locationMessage> | null;
}) {
  const t = useT();
  if (notice === null) return null;
  return (
    <View className="px-4 py-2" accessibilityLiveRegion="polite">
      <AppText variant="caption" tone="secondary">
        {t(notice.key, notice.params)}
      </AppText>
    </View>
  );
}
