import { ArrowRight, Navigation } from "lucide-react-native";
import { View } from "react-native";
import { useT } from "../../i18n/I18nProvider.tsx";
import { SecondaryButton } from "../../ui/SecondaryButton.tsx";
import { hasCoordinates } from "./assignment-parser.ts";
import type { DayTask } from "./domain.ts";

interface Props {
  readonly row: DayTask;
  readonly isActing: boolean;
  readonly onDirections: () => void;
  readonly onStart: () => void;
}

/** Directions remain available even when the plan does not offer Start. */
export function RouteActions({ row, isActing, onDirections, onStart }: Props) {
  const t = useT();
  if (row.completion === "complete") return null;
  const canStart = row.timing?.canStart ?? true;
  return (
    <View className="gap-3">
      <SecondaryButton
        icon={Navigation}
        label={t("mobile.day.navigate")}
        disabled={isActing || !hasCoordinates(row.task)}
        onPress={onDirections}
      />
      {canStart ? (
        <SecondaryButton icon={ArrowRight} label={t("field.day.start")} onPress={onStart} />
      ) : null}
    </View>
  );
}
