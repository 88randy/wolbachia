import { useTranslation } from "react-i18next";
import type { Schemas } from "@wolbachia/api-client";
import { useQuantityText } from "../use-quantity-text";
import { manifestLineLabel } from "./transfer-identities";

/** One unknown label kept on record: who saw it, the note, photos and the line that replaced it. */
export function TransferObservation(props: {
  observation: Schemas["Observation"];
  line: Schemas["TransferLine"] | undefined;
  who: string;
}) {
  const { t } = useTranslation();
  const quantityText = useQuantityText();
  const { observation, line } = props;
  const photos = observation.evidence_ids?.length ?? 0;
  return (
    <li className="flex flex-col gap-0.5 text-label">
      <span className="font-medium text-ink">
        {t("transfers.observation.item", {
          who: props.who,
          code: observation.unidentified_code,
          quantity: quantityText(observation.quantity),
        })}
      </span>
      <span className="text-ink-2">{observation.note || t("transfers.observation.noNote")}</span>
      {line && (
        <span className="text-ink-2">
          {t("transfers.unknown.corrected", { line: manifestLineLabel(line, t) })}
        </span>
      )}
      {photos > 0 && (
        <span className="text-ink-2">{t("transfers.observation.photos", { count: photos })}</span>
      )}
    </li>
  );
}
