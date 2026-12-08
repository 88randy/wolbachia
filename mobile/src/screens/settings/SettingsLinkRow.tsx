import { ChevronRight } from "lucide-react-native";
import type { LucideIcon } from "lucide-react-native";
import { Pressable } from "react-native";
import { useTheme } from "../../theme/ThemeProvider.tsx";
import { AppText } from "../../ui/AppText.tsx";
import { KIT_ICON_STROKE } from "../../ui/kit-styles.ts";

/** A full-width row that opens another screen; the label wraps at word boundaries. */
export function SettingsLinkRow({
  icon: IconComponent,
  label,
  onPress,
}: {
  readonly icon: LucideIcon;
  readonly label: string;
  readonly onPress: () => void;
}) {
  const { theme } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className="min-h-14 flex-row items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-2 active:opacity-80"
    >
      <IconComponent color={theme.color.action} size={24} strokeWidth={KIT_ICON_STROKE} />
      <AppText variant="bodyStrong" className="flex-1">
        {label}
      </AppText>
      <ChevronRight color={theme.color.text.tertiary} size={22} strokeWidth={KIT_ICON_STROKE} />
    </Pressable>
  );
}
