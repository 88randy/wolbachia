import { useTranslation } from "react-i18next";
import type { Schemas } from "@wolbachia/api-client";
import { TransferObservation } from "./TransferObservation";

/** Unknown labels kept on record in a reception (observations never open a difference). */
export function TransferObservations({
  observations,
  lines,
  who,
}: {
  observations: readonly Schemas["Observation"][];
  lines: readonly Schemas["TransferLine"][];
  who: string | null | undefined;
}) {
  const { t } = useTranslation();
  if (observations.length === 0) return null;
  return (
    <section className="flex flex-col gap-2">
      <h4 className="m-0 text-label font-semibold text-ink">{t("transfers.observation.title")}</h4>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {observations.map((observation) => (
          <TransferObservation
            key={observation.scan_id}
            observation={observation}
            line={lines.find((item) => item.id === observation.replaced_by_line_id)}
            who={who ?? t("inventory.state.unconfigured")}
          />
        ))}
      </ul>
    </section>
  );
}
