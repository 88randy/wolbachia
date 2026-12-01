import { View } from "react-native";
import { useT } from "../i18n/I18nProvider.tsx";
import { AppText } from "../ui/AppText.tsx";
import { Button } from "../ui/Button.tsx";

interface Props {
  readonly emptyMessage?: string;
  readonly onClearFilter?: () => void;
}

/** An empty filtered view offers recovery without replacing the empty-day message. */
export function MapLegendEmpty({ emptyMessage, onClearFilter }: Props) {
  const t = useT();
  return (
    <View>
      <AppText accessibilityLiveRegion="polite">
        {emptyMessage ?? t("mobile.map.noFilterResults")}
      </AppText>
      {emptyMessage === undefined && onClearFilter ? (
        <Button variant="text" label={t("mobile.map.clearFilter")} onPress={onClearFilter} />
      ) : null}
    </View>
  );
}
