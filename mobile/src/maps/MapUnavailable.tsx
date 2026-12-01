import { View } from "react-native";
import { useT } from "../i18n/I18nProvider.tsx";
import { useStyles } from "../theme/ThemeProvider.tsx";
import { AppText } from "../ui/AppText.tsx";
import { Button } from "../ui/Button.tsx";
import { Icon } from "../ui/Icon.tsx";
import { Skeleton } from "../ui/Skeleton.tsx";
import { useTheme } from "../theme/ThemeProvider.tsx";
import { AppScrollView } from "../ui/AppScrollView.tsx";
import { createMapStyles } from "./map-styles.ts";

interface Props {
  readonly isLoading: boolean;
  readonly onRetry: () => void;
  readonly onViewList?: () => void;
}

export function MapUnavailable({ isLoading, onRetry, onViewList }: Props) {
  const t = useT();
  const { theme } = useTheme();
  const styles = useStyles(createMapStyles);
  if (isLoading) {
    return (
      <View style={styles.centered} accessibilityLiveRegion="polite">
        <Skeleton />
        <AppText variant="caption">{t("mobile.map.loading")}</AppText>
      </View>
    );
  }
  return (
    <AppScrollView style={styles.canvas} contentContainerStyle={styles.centered}>
      <Icon name="map" color={theme.color.text.secondary} size={48} />
      <AppText variant="button" accessibilityRole="header">
        {t("mobile.map.unavailable")}
      </AppText>
      <AppText>{t("mobile.map.unavailableHint")}</AppText>
      {onViewList ? (
        <Button label={t("mobile.map.viewList")} icon="list" onPress={onViewList} />
      ) : null}
      <Button label={t("mobile.map.retry")} variant="text" icon="refresh" onPress={onRetry} />
    </AppScrollView>
  );
}
