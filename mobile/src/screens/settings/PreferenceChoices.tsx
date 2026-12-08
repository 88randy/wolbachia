import { Check } from "lucide-react-native";
import { Pressable, View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider.tsx";
import { AppText } from "../../ui/AppText.tsx";
import { KIT_ICON_STROKE } from "../../ui/kit-styles.ts";

export interface PreferenceOption {
  readonly id: string;
  readonly label: string;
}

interface Props {
  readonly title: string;
  readonly options: readonly PreferenceOption[];
  readonly selectedId: string;
  readonly onSelect: (id: string) => void;
}

/** A fixed slot: the check never moves the label. */
function CheckSlot({ isSelected }: { readonly isSelected: boolean }) {
  const { theme } = useTheme();
  return (
    <View className="h-6 w-6 items-center justify-center">
      {isSelected ? (
        <Check color={theme.color.action} size={22} strokeWidth={KIT_ICON_STROKE} />
      ) : null}
    </View>
  );
}

function Option({
  option,
  isSelected,
  onSelect,
}: {
  readonly option: PreferenceOption;
  readonly isSelected: boolean;
  readonly onSelect: (id: string) => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: isSelected }}
      accessibilityLabel={option.label}
      onPress={() => {
        onSelect(option.id);
      }}
      className={`min-h-14 flex-row items-center gap-3 rounded-2xl border-2 px-4 py-2 ${isSelected ? "border-action bg-tint" : "border-line bg-surface"}`}
    >
      <AppText variant="bodyStrong" className="flex-1">
        {option.label}
      </AppText>
      <CheckSlot isSelected={isSelected} />
    </Pressable>
  );
}

/** One setting: its name and one row per choice (never side by side, so no label is squeezed). */
export function PreferenceChoices({ title, options, selectedId, onSelect }: Props) {
  return (
    <View accessibilityRole="radiogroup" className="gap-2">
      <AppText variant="bodyStrong" tone="secondary">
        {title}
      </AppText>
      {options.map((option) => (
        <Option
          key={option.id}
          option={option}
          isSelected={option.id === selectedId}
          onSelect={onSelect}
        />
      ))}
    </View>
  );
}
