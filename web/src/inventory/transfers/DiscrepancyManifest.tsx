import { useTranslation } from "react-i18next";
import type { Schemas } from "@wolbachia/api-client";
import type { TFunction } from "i18next";
import { manifestLineLabel } from "./transfer-identities";
import { NO_NAME } from "../../lookups/use-reference-names";
import { useQuantityText } from "../use-quantity-text";
import { FactList } from "../../components/kit/FactList";

type Lines = readonly Schemas["TransferLine"][];

/** The lot code of a line of this transfer; an unknown line reads "—", never an id. */
function lineName(lines: Lines, lineId: string, t: TFunction) {
  const line = lines.find((line) => line.id === lineId);
  return line ? manifestLineLabel(line, t) : NO_NAME;
}

function useManifestRows(manifest: Schemas["TransferManifest"], lines: Lines) {
  const { t } = useTranslation();
  const expected =
    manifest.lines?.map((line) => ({
      id: `expected-${line.id}`,
      label: `${lineName(lines, line.id, t)} · ${
        line.piece_id ? t("discrepancies.history.piece") : t("discrepancies.history.bulk")
      }`,
      quantity: line.quantity,
    })) ?? [];
  const received = Object.entries(manifest.received ?? {}).map(([id, quantity]) => ({
    id: `received-${id}`,
    label: `${t("discrepancies.history.received")} · ${lineName(lines, id, t)}`,
    quantity,
  }));
  const missing =
    manifest.missing?.map((line) => ({
      id: `missing-${line.line_id}`,
      label: `${t("discrepancies.kind.missing")} · ${lineName(lines, line.line_id, t)}`,
      quantity: line.quantity,
    })) ?? [];
  return [...expected, ...received, ...missing];
}
export function DiscrepancyManifest({
  manifest,
  lines,
}: {
  manifest: Schemas["TransferManifest"];
  lines: Lines;
}) {
  const rows = useManifestRows(manifest, lines);
  const quantityText = useQuantityText();
  return (
    <FactList
      facts={rows.map((row) => ({
        id: row.id,
        label: row.label,
        value: quantityText(row.quantity),
      }))}
    />
  );
}
