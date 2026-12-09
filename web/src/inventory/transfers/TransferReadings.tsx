import { useTranslation } from "react-i18next";
import type { Schemas } from "@wolbachia/api-client";
import { FactList } from "../../components/kit/FactList";
import { useFormatDateTime } from "../../format/use-format-date-time";

/** The readings taken at the receiving place as part of the receipt. */
export function TransferReadings({
  readings,
  lines,
}: {
  readings: readonly Schemas["ManifestCondition"][];
  lines: readonly Schemas["TransferLine"][];
}) {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  if (readings.length === 0) return null;
  return (
    <section className="flex flex-col gap-2">
      <h4 className="m-0 text-label font-semibold text-ink">{t("transfers.reading.title")}</h4>
      <FactList
        facts={readings.map((reading) => ({
          id: `${reading.lot_id}-${reading.device_time}`,
          label: t("transfers.reading.item", {
            lot: lines.find((line) => line.lot_id === reading.lot_id)?.lot_code ?? "—",
            time: format(reading.device_time),
          }),
          value: t("transfers.reading.values", {
            temperature: reading.temperature_c,
            humidity: reading.humidity_pct,
          }),
        }))}
      />
    </section>
  );
}
