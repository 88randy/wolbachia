import { useTranslation } from "react-i18next";
import { READING_SLOTS } from "./reception-conditions";
import type { ReceptionLot } from "./reception-conditions";
import { ReceptionConditionSlot } from "./ReceptionConditionSlot";
import type { useTransferReception } from "./use-transfer-reception";

/** The two daily readings of one biological lot. */
export function ReceptionConditionLot(props: {
  lot: ReceptionLot;
  model: ReturnType<typeof useTransferReception>;
  isDisabled: boolean;
}) {
  const { t } = useTranslation();
  return (
    <fieldset
      disabled={props.isDisabled}
      className="m-0 flex min-w-0 flex-col gap-3 rounded-xl border border-line bg-surface p-4"
    >
      <legend className="px-1 text-sm font-semibold text-ink">
        {t("transfers.conditions.lot", { code: props.lot.code })}
      </legend>
      {READING_SLOTS.map((slot) => (
        <ReceptionConditionSlot
          key={slot}
          lot={props.lot}
          slot={slot}
          model={props.model}
          isDisabled={props.isDisabled}
        />
      ))}
    </fieldset>
  );
}
