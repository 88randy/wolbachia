import type { ReactNode } from "react";
import { View } from "react-native";
import { AppText } from "../../ui/AppText.tsx";
import { kitShadow } from "../../ui/kit-styles.ts";

/** The one section pattern of Ajustes: a card with its heading, then its content. */
export function SettingsSection({
  title,
  children,
}: {
  readonly title: string;
  readonly children: ReactNode;
}) {
  return (
    <View className="gap-3 rounded-card border border-line bg-surface p-4" style={kitShadow.card}>
      <AppText variant="h2" accessibilityRole="header">
        {title}
      </AppText>
      {children}
    </View>
  );
}
