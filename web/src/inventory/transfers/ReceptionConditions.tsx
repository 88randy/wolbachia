import { useTranslation } from "react-i18next";
import { InlineNotice } from "../../ui/InlineNotice";
import { ReceptionConditionLot } from "./ReceptionConditionLot";
import type { useTransferReception } from "./use-transfer-reception";

/**
 * The receiving place measures its biological lots as part of the receipt: both daily readings
 * go in the receive request, never before the lot has arrived.
 */
export function ReceptionConditions({
  model,
  isBlocked,
}: {
  model: ReturnType<typeof useTransferReception>;
  isBlocked: boolean;
}) {
  const { t } = useTranslation();
  const { lots, canRecord } = model.conditions;
  if (lots.length === 0) return null;
  return (
    <section aria-labelledby="reception-conditions" className="flex min-w-0 flex-col gap-3">
      <h3 id="reception-conditions" className="m-0 text-sm font-semibold text-ink">
        {t("transfers.conditions.title")}
      </h3>
      <p className="m-0 text-label text-ink-2">{t("transfers.conditions.intro")}</p>
      {!canRecord && (
        <InlineNotice tone="warning">{t("transfers.conditions.blocked")}</InlineNotice>
      )}
      {lots.map((lot) => (
        <ReceptionConditionLot
          key={lot.id}
          lot={lot}
          model={model}
          isDisabled={!canRecord || isBlocked}
        />
      ))}
    </section>
  );
}
