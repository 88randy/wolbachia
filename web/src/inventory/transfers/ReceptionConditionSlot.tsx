import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { FieldGrid } from "../../components/kit/FieldGrid";
import { minuteText } from "../inventory-form-values";
import { ReceptionConditionField } from "./ReceptionConditionField";
import { readingKey } from "./reception-conditions";
import type { ReceptionLot } from "./reception-conditions";
import type { useTransferReception } from "./use-transfer-reception";

const NAMES = ["time", "temperature_c", "humidity_pct"] as const;

/** The protocol window this slot's time must fall in, when the lot's protocol was readable. */
function windowHint(window: ReceptionLot["windows"][number] | undefined, t: TFunction) {
  return window
    ? t("transfers.conditions.window", { start: minuteText(window[0]), end: minuteText(window[1]) })
    : undefined;
}

/** One daily reading: its time on the organization's clock, then temperature and humidity. */
export function ReceptionConditionSlot(props: {
  lot: ReceptionLot;
  slot: number;
  model: ReturnType<typeof useTransferReception>;
  isDisabled: boolean;
}) {
  const { t } = useTranslation();
  const title = t("transfers.conditions.slot", { number: props.slot + 1 });
  const hint = windowHint(props.lot.windows[props.slot], t);
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <p className="m-0 text-label font-semibold text-ink">{title}</p>
      <FieldGrid>
        {NAMES.map((name) => (
          <ReceptionConditionField
            key={name}
            readingKey={readingKey(props.lot.id, props.slot)}
            name={name}
            model={props.model}
            hint={name === "time" ? hint : undefined}
            isDisabled={props.isDisabled}
          />
        ))}
      </FieldGrid>
    </div>
  );
}
