import { View } from "react-native";
import { useT } from "../../i18n/I18nProvider.tsx";
import { AppText } from "../../ui/AppText.tsx";
import { Counter } from "../../ui/Counter.tsx";
import { LossDetails } from "./LossDetails.tsx";
import { ReturnedField } from "./ReturnedField.tsx";
import type { StepProps } from "./close-steps.ts";
import type { ReconcileDraft } from "./domain.ts";
import {
  hasLoss,
  lostOf,
  returnedOf,
  withLost,
  withReturned,
  type Shrinkage,
  type SupplyLineRef,
} from "./supply-line.ts";

interface Props extends Pick<StepProps, "model" | "draft"> {
  readonly line: SupplyLineRef;
  readonly index: number;
}

function replaceSupply(
  supplies: readonly ReconcileDraft[],
  next: ReconcileDraft,
): readonly ReconcileDraft[] {
  return supplies.map((item) => (item.eventId === next.eventId ? next : item));
}

function LostCounter({
  lost,
  setLost,
}: {
  readonly lost: Shrinkage;
  readonly setLost: (change: Partial<Shrinkage>) => void;
}) {
  const t = useT();
  return (
    <Counter
      label={t("field.close.lost")}
      value={Number(lost.quantity || "0")}
      onChange={(value) => {
        setLost({ quantity: String(value) });
      }}
    />
  );
}

/** One receipt line: what comes back, what was lost and, when something was, why. */
export function SupplyLine({ model, draft, line, index }: Props) {
  const t = useT();
  const lost = lostOf(line);
  const patch = (next: ReconcileDraft) => {
    model.edit({ supplies: replaceSupply(draft.supplies, next) });
  };
  const setLost = (change: Partial<Shrinkage>) => {
    patch(withLost(line, change));
  };
  return (
    <View className="gap-3">
      <AppText variant="h2">{t("field.close.supply", { number: index + 1 })}</AppText>
      <ReturnedField
        returned={returnedOf(line)}
        onChange={(value) => {
          patch(withReturned(line, value));
        }}
      />
      <LostCounter lost={lost} setLost={setLost} />
      {hasLoss(lost) ? (
        <LossDetails model={model} supply={line.supply} lost={lost} setLost={setLost} />
      ) : null}
    </View>
  );
}
